// Autodiagnosi del plugin: versioni di CLI e runtime, manifest engines, schema dello storage e
// disponibilità delle host API. Adattata (MIT) da rengaryang/orca-review-board v0.2.6
// (src/osaDoctor.ts), con i metodi host che Regia usa davvero.
import {
  MIN_ORCA_VERSION,
  PLUGIN_ENGINES,
  PLUGIN_VERSION,
  SUPPORTED_SCHEMA_VERSION,
  versionAtLeast,
  type DoctorReport,
  type RuntimeProbe
} from './osa'

export interface DoctorHostInfo {
  api?: { major: number; minor: number }
  available: string[]
  missing: string[]
}

export const REQUIRED_HOST_METHODS = ['workspace.list', 'notifications.show', 'statusBar.update']

export const OPTIONAL_HOST_METHODS = [
  'workspace.open',
  'terminal.focus',
  'commands.run',
  'agents.list',
  'workspace.readContext',
  'agent.listSessions'
]

export const DOCTOR_HOST_METHODS = [...REQUIRED_HOST_METHODS, ...OPTIONAL_HOST_METHODS]

export interface HostCapabilitySource {
  api?: { major: number; minor: number }
  has?: (method: string) => boolean
}

export function hostCapabilities(source: HostCapabilitySource): DoctorHostInfo {
  const available: string[] = []
  const missing: string[] = []
  const has = typeof source.has === 'function' ? source.has.bind(source) : () => true
  for (const method of DOCTOR_HOST_METHODS) {
    if (has(method)) available.push(method)
    else missing.push(method)
  }
  return {
    ...(source.api ? { api: { major: source.api.major, minor: source.api.minor } } : {}),
    available,
    missing
  }
}

export interface RuntimeProbeReads {
  version: () => Promise<string>
  status: () => Promise<any>
  check: () => Promise<any>
}

/** Legge versione CLI, versione runtime e verifica il contratto minimo (`run-list --limit 1`). */
export async function probeRuntime(reads: RuntimeProbeReads, options: { minimumVersion?: string; now?: number } = {}): Promise<RuntimeProbe> {
  const minimum = options.minimumVersion ?? MIN_ORCA_VERSION
  const warnings: string[] = []
  let cliVersion = ''
  let runtimeVersion = ''
  let contractOk = true
  try {
    const raw = String(await reads.version())
    const match = raw.match(/(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)/)
    if (!match) {
      contractOk = false
      warnings.push('Could not read a version number from orca --version')
    } else {
      cliVersion = match[1]
      if (!versionAtLeast(cliVersion, minimum)) {
        warnings.push(`Orca CLI ${cliVersion} is older than the required ${minimum}`)
        contractOk = false
      }
    }
  } catch (error) {
    contractOk = false
    warnings.push(`CLI version check failed: ${error instanceof Error ? error.message : String(error)}`)
  }
  try {
    const status = await reads.status()
    const runtime = status?.runtime && typeof status.runtime === 'object' ? status.runtime : {}
    runtimeVersion = typeof runtime.appVersion === 'string' ? runtime.appVersion : ''
    if (!runtime.reachable) warnings.push('Orca runtime is not reachable right now')
    if (!runtimeVersion) {
      contractOk = false
      warnings.push('orca status did not return runtime.appVersion')
    } else if (!versionAtLeast(runtimeVersion, minimum)) {
      warnings.push(`Orca runtime ${runtimeVersion} is older than the required ${minimum}`)
      contractOk = false
    }
  } catch (error) {
    contractOk = false
    warnings.push(`Runtime status check failed: ${error instanceof Error ? error.message : String(error)}`)
  }
  try {
    await reads.check()
  } catch (error) {
    contractOk = false
    warnings.push(`Lightweight run-list contract check failed: ${error instanceof Error ? error.message : String(error)}`)
  }
  return {
    cliVersion,
    runtimeVersion,
    contractOk,
    warnings,
    lastProbeAt: new Date(options.now ?? Date.now()).toISOString()
  }
}

export function manifestRequiredVersion(engines: string): string {
  const match = (engines || '').match(/^>=\s*(\d+\.\d+\.\d+)/)
  return match?.[1] || MIN_ORCA_VERSION
}

export interface DoctorManifestInfo {
  version?: string
  engines?: string
  valid: boolean
}

export interface DoctorInput {
  probe: RuntimeProbe
  host: DoctorHostInfo
  storage: {
    schemaVersion: number
    supported: number
    readOnly: boolean
    warnings?: string[]
  }
  manifest?: DoctorManifestInfo
  now?: Date
}

export function runDoctor(input: DoctorInput): DoctorReport {
  const now = input.now || new Date()
  const warnings: string[] = []
  const errors: string[] = []
  const manifest = input.manifest ?? { valid: true }
  if (!manifest.valid) errors.push('orca-plugin.json is missing or not valid JSON')
  const manifestVersion = manifest.version || PLUGIN_VERSION
  const engines = manifest.engines || PLUGIN_ENGINES
  const requiredVersion = manifestRequiredVersion(engines)
  if (manifest.engines && requiredVersion !== manifest.engines.replace(/^>=\s*/, '')) {
    warnings.push(`Unusual manifest engines range: ${engines}`)
  }

  const probe = input.probe
  for (const warning of probe.warnings || []) if (!warnings.includes(warning)) warnings.push(warning)
  const cliCompatible = Boolean(probe.cliVersion) && versionAtLeast(probe.cliVersion, requiredVersion)
  const runtimeCompatible = Boolean(probe.runtimeVersion) && versionAtLeast(probe.runtimeVersion, requiredVersion)
  if (!probe.cliVersion) errors.push('Could not read the Orca CLI version')
  else if (!cliCompatible) errors.push(`Orca CLI ${probe.cliVersion} does not satisfy manifest engines ${engines}`)
  if (!probe.runtimeVersion) errors.push('Could not read the Orca runtime version')
  else if (!runtimeCompatible) errors.push(`Orca runtime ${probe.runtimeVersion} does not satisfy manifest engines ${engines}`)
  if (!probe.contractOk) errors.push('Orca CLI contract check failed')

  if (input.storage.readOnly) {
    errors.push(`Plugin storage schemaVersion=${input.storage.schemaVersion} is newer than supported ${input.storage.supported}; running read-only`)
  }
  if (input.storage.schemaVersion > input.storage.supported) {
    errors.push(`Plugin storage version ${input.storage.schemaVersion} is newer than supported ${input.storage.supported}`)
  }
  for (const warning of input.storage.warnings || []) if (!warnings.includes(warning)) warnings.push(warning)

  for (const method of input.host.missing) {
    if (REQUIRED_HOST_METHODS.includes(method)) errors.push(`This Orca is missing a required host capability: ${method}`)
    else warnings.push(`This Orca is missing an optional host capability: ${method} (the related feature degrades)`)
  }
  if (!input.host.api) warnings.push('No host API version reported; capability checks rely on host.has')

  return {
    ok: errors.length === 0,
    checkedAt: now.toISOString(),
    cliVersion: probe.cliVersion,
    runtimeVersion: probe.runtimeVersion,
    contractOk: probe.contractOk,
    manifest: {
      version: manifestVersion,
      engines,
      requiredVersion,
      compatible: cliCompatible && runtimeCompatible
    },
    storage: {
      schemaVersion: input.storage.schemaVersion,
      supported: input.storage.supported || SUPPORTED_SCHEMA_VERSION,
      readOnly: input.storage.readOnly
    },
    host: input.host,
    warnings,
    errors
  }
}
