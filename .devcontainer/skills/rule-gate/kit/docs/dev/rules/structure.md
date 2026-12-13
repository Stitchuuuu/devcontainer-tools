> Français : [structure.fr.md](structure.fr.md)

# Structure — where a file lives

What goes in which folder, and when a file earns its own. A new app has no tree to
copy : these rules keep it from growing the usual junk drawers.

- **A file lives with its subject**, never in a folder named after its calling
  convention : no `utils/`, `helpers/` or `classes/`. *Why* : such a folder is a
  grouping by shape, and it pulls apart files that belong together.
- **One consumer and under about 50 code lines is not a file** : inline it. *Why*
  : a small module with a single consumer costs a reviewer more than the code it
  holds, since it must be opened to find it does nothing. A test is not a consumer.
- **A registry keeps its file**, whatever its size. It is a declaration table the
  app is configured from (routes, modals), looked up by subject and grown one
  entry per feature. It holds data, not logic : the day it gains a function beyond
  the table, the exception lapses.
- **A file moves to a shared folder the day a second consumer appears**, never in
  anticipation. *Why* : the shared place is guessed wrong before the second
  consumer shows what they have in common.
- **Never export for a test.** An export whose only consumer is its own test
  belongs inside the test of the thing that uses it. *Why* : the export widens the
  module's surface for nothing the product uses.
- **A new top-level directory is a decision**, not an implementation detail : take
  it to the human. *Why* : it changes what every reader expects to find at the root.
- **Import by a stable alias, not by climbing `../`**, when the app defines one.
  *Why* : a relative climb breaks when files move. Same directory keeps `./foo`.
- **No log file, no custom logger.** stdout is the log channel, stderr the error
  channel. *Why* : where the output goes is the host's choice, not the app's.

Checked by : read, not checked.
