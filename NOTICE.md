# Regia: notices

Copyright (c) 2026 cryptosecco. Licensed under the MIT License (see LICENSE).

## Fork and integrated work

This fork is maintained at https://github.com/rengaryang/orca-regia-plugin, based on
cryptosecco/orca-regia-plugin 0.9.5 (MIT, Copyright (c) 2026 cryptosecco). The original
license and this notice are retained.

The Review, Run/ticket, queue-scan/notification and Doctor capabilities added in 0.10.0 are
adapted from rengaryang/orca-review-board v0.2.6 (MIT, Copyright (c) 2026 ahang008),
https://github.com/rengaryang/orca-review-board. The review state machine, Run model,
collection/detail/cache helpers, notification deduplication and Doctor checks were ported
and rewritten for Regia's TypeScript/HTML style while keeping the same MIT terms.

## Usage / Context Insights (0.11.0)

The Usage / Context Insights view, local log parsers, cost estimation, aggregate model and
panel implementation added in 0.11.0 were written independently for Regia in an MIT style. Their
feature set and behavior were informed by reading the public documentation of:

- **LeriusLei/orca-context** (Context Insights for Orca), licensed under GPL-3.0,
  https://github.com/LeriusLei/orca-context
- **dsh-context**, https://github.com/bowenliang123/dsh-context

No source code, comments, assets or other copyrightable material from LeriusLei/orca-context
(GPL-3.0) or dsh-context is copied, ported or included in this repository. The implementation
here is original MIT-licensed code. Orca's own plugin host API and UI conventions remain subject
to their respective licenses and terms.

## Third-party marks

The MIT License covers the plugin's own code and pictures. It does not cover the marks below, which
belong to their owners. They are shown only to identify which command-line tool an agent is running;
their use does not mean that the owners sponsor, endorse or are affiliated with this plugin.

- "Grok" and the Grok mark are trademarks of xAI (SpaceXAI), the developer of Grok.
  panel/marchi/grok-cli.svg is the mark the Grok CLI draws on its start screen with braille
  characters, redrawn one dot per pixel and not otherwise changed. Used under xAI's Brand Guidelines,
  which allow the marks to be used to accurately refer to xAI's services:
  https://x.ai/legal/brand-guidelines

- "Codex" and "OpenAI" are trademarks of OpenAI. The panel writes "Codex" in text and the two
  characters ">_" that open the Codex CLI start screen; it ships no OpenAI logo.
  https://openai.com/brand/

- "Claude" and "Claude Code" are trademarks of Anthropic, PBC. Only the name is written, in plain
  text. Anthropic's Trademark Guidelines allow its marks only as specifically permitted, in materials
  approved beforehand, so the panel shows a plain circle instead of any Anthropic mark or character:
  https://www.anthropic.com/legal/trademark-guidelines

- "Gemini" and "Gemini CLI" are trademarks of Google LLC. Only the name is written, in plain text.
  Google licenses its brand features only after it approves a permission request, so the panel shows
  a plain triangle instead of the Gemini CLI icon:
  https://partnermarketinghub.withgoogle.com/brands/google/trademarks-and-terms/terms-and-conditions/

## Third-party icons

The mark next to a bot that lives on a paired Orca server (two shelves, each with a light) follows the
"server" icon of Lucide, the icon set Orca itself uses for it. Lucide is licensed under the ISC License.
Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other
copyright (c) for Lucide are held by Lucide Contributors 2022. https://lucide.dev/license
