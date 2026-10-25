/**
 * Taskwarrior's built-in `default.theme`, verbatim (doc/rc/default.theme as of
 * Taskwarrior 3.5.0).
 *
 * Starting with Taskwarrior 3.5.0, the auto-generated `.taskrc` (written on first
 * run when `rc.confirmation=off`, which this app always sets) contains
 * `include default.theme` instead of inline color definitions. Taskwarrior
 * resolves that relative include against `TASK_RCDIR`, an install-time path
 * (e.g. `/usr/local/share/doc/task/rc`) that doesn't exist in this WASM build
 * (there's no `cmake --install` step). The Nix build defines `TASK_TEST_RCDIR`
 * to point at `/wasm-rc` instead (see `patches/0006-wasm-default-theme-rcdir.patch`),
 * so Taskwarrior looks for `/wasm-rc/default.theme` specifically -- this constant
 * is written to exactly that path by `App.tsx`'s `preRun` hook, before any
 * Taskwarrior command can run.
 */
export const WASM_RC_DIR = '/wasm-rc';
export const DEFAULT_THEME_PATH = `${WASM_RC_DIR}/default.theme`;

export const DEFAULT_THEME_CONTENT = `# Color controls.
color=1                                         # Enable color

# Here is the rule precedence order, highest to lowest.
# Note that these are just the color rule names, without the leading 'color.'
#       and any trailing '.value'.
rule.precedence.color=deleted,completed,active,keyword.,tag.,project.,overdue,scheduled,due.today,due,blocked,blocking,recurring,tagged,uda.

# General decoration
rule.color.merge=1
color.label=
color.label.sort=
color.alternate=on gray2
color.header=color3
color.footnote=color3
color.warning=bold red
color.error=white on red
color.debug=color4

# Task state
color.completed=
color.deleted=
color.active=rgb555 on rgb410
color.recurring=rgb013
color.scheduled=on rgb001
color.until=
color.blocked=white on color8
color.blocking=black on color15

# Project
color.project.none=

# Priority UDA
color.uda.priority.H=color255
color.uda.priority.L=color245
color.uda.priority.M=color250

# Tags
color.tag.next=rgb440
color.tag.none=
color.tagged=rgb031

# Due
color.due.today=rgb400
color.due=color1
color.overdue=color9

# Report: burndown
color.burndown.done=on rgb010
color.burndown.pending=on color9
color.burndown.started=on color11

# Report: history
color.history.add=color0 on rgb500
color.history.delete=color0 on rgb550
color.history.done=color0 on rgb050

# Report: summary
color.summary.background=white on color0
color.summary.bar=black on rgb141

# Command: calendar
color.calendar.due.today=color15 on color1
color.calendar.due=color0 on color1
color.calendar.holiday=color0 on color11
color.calendar.scheduled=rgb013 on color15
color.calendar.overdue=color0 on color9
color.calendar.today=color15 on rgb013
color.calendar.weekend=on color235
color.calendar.weeknumber=rgb013

# Command: sync
color.sync.added=rgb010
color.sync.changed=color11
color.sync.rejected=color9

# Command: undo
color.undo.after=color2
color.undo.before=color1
`;
