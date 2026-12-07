# Reference counters guard deletes

A Trail that has Hikes, and a Hiker who is on a Hike, must not be deleted. DynamoDB transactions can only check items named by key, not the result of a query, so "no Hike points here" can't be part of the delete. We keep a `hikeCount` on each Trail and Hiker item. Every write that creates, edits or deletes a Hike changes those counts in the same transaction. A delete is then a single write conditioned on `hikeCount = 0`, and DynamoDB orders it against any concurrent Hike write on the same item, so no orphan Hike can appear. The counts also feed the Catalogue's Hike count and the per-Hiker counts without reading every Hike.

## Considered Options

- **Query the Hikes, then delete** (the Park pattern for Trails today): simplest, but a Hike written between the query and the delete is left pointing at a missing Trail, and every count means reading all Hikes.
- **Mark the Trail "being deleted", query, then delete or unmark**: also race-free, but three steps, a Trail stuck in that state if the Lambda dies halfway, and no help with counts.
- **Query, then delete, and tolerate the rare orphan**: drops the rule that a delete harming a Hike is refused.

## Consequences

- Editing a Hike works out what changed: it decrements the old Trail and the Hikers taken off, increments the new ones, and is conditioned on the Hike's `updatedAt` so two concurrent edits can't skew the counts.
- Counts can drift after a hand edit or a restore, so a script recomputes them from the Hikes. Tests cover every write path.
