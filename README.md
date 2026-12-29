# CampusFind

Campus lost-and-found demo with a searchable noticeboard, private FIFO claim review and a live algorithm lab.

[Open the GitHub Pages demo](https://sinchana-dot.github.io/CampusFind/)

The `gh-pages` branch serves the browser frontend. It connects to the existing ChatGPT Sites Worker API and D1 database for shared persistent state. The original hosted demo is retained as a functional fallback.

Use fictional items, aliases and clues only. Never enter real IDs or contact details.
This is an AI-generated reference implementation for learning and testing. The course requires individual implementation and explanation of the core algorithms.

## Run locally

Use Node.js 24 with built-in SQLite. No dependencies or package installation are required.
Open Terminal inside the extracted CampusFind folder and run:

```sh
node --test tests.js
node server.js
```

Visit http://localhost:3000. Copy the **local** reviewer key from Terminal into Reviewer. It changes after a restart unless REVIEW_KEY is set externally. The hosted key is separate. Never commit a key, database or .env file. Stop the server with Control+C.

## Demo route

1. Search for headphones, then CF-1002. View matches and compare three reasons for CF-1001.
2. Open CF-1001. Request a claim with a fictional clue. Submit a second claim.
3. Unlock Reviewer. Reject the first, independently verify the second and approve it. Returned items disappear from suggestions. Remaining claims on that item can only be rejected.
4. As reviewer, return to Item board. Open another unclaimed item, edit or delete it, then restore it from Reviewer. Returned items are locked.
5. Compare Bubble and Insertion for newest date or alphabetical name. Performance uses fixed separate samples so public edits do not change the comparison. Click Item board or Reviewer to reload after a conflicting write.

## Code map

- engine.js implements singly linked active records, a linked FIFO queue and LIFO stack, chained hashes for IDs and categories, linear substring search and two stable sorts. The exact ID format is CF- followed by digits. Lost reports consider open found items in the same category. Shared words, same location and dates within two days each add one reason. Stronger matches come first by insertion.
- api.js reconstructs structures from the snapshot and applies a version-checked write. Public responses exclude evidence. Approval updates the found record only. Lost reports have no automatic ownership link.
- ui.js renders the board, matches, claims and timing table. index.html and style.css provide the layout.
- server.js uses local demo.sqlite. build.js generates a Worker bundle with the same API. For hosted use bind DB to a D1 database, apply drizzle/0000_board.sql once and configure REVIEW_KEY as a private environment secret.
- tests.js uses Node's test runner. Built-in sorting appears only as an independent test oracle.

## Costs and limits

List head insertion, stack push/pop and queue operations take constant time. List removal and linear search traverse up to n records. Hash lookup averages O(1) for bounded keys with controlled load, worst O(n). Index construction takes expected O(n) space and time. The two sorts take O(n²) worst time and copy O(n) records. Matching scans k category candidates and ranks m hits in O(k + m²) with bounded fields. Web requests also read and serialize the snapshot, so the full request is not constant time. The demo caps reports at 900 including deleted rows, pending claims at 300 and recent decisions at 100. There are no individual accounts, rate limits, notifications or real identity checks.
