# Sample files for testing

Ready-made inputs for walking through Atome from a clean start. Nothing here is a real drawing or specification.

## Start from scratch

Run these yourself in a terminal (they rebuild the local database, so any data you entered is lost):

| Command                  | Result                                                                  |
| ------------------------ | ----------------------------------------------------------------------- |
| `npm run db:reset`       | Fresh database with the two accounts **and** two sample projects.       |
| `npm run db:reset:empty` | Fresh database with **only** the two accounts, no projects at all.      |

Accounts (both): `reviewer@atome.test` (can approve) and `admin@atome.test` (cannot approve), password `Atome-Local-2026!`.

## Specification text — `specifications/`

On a project's **Specifications** tab choose **Load text file** (or paste the text), then **Extract Requirements**.

| File                              | What it exercises                                                                              |
| --------------------------------- | ---------------------------------------------------------------------------------------------- |
| `01-level-1-corridor.txt`         | The standard example: D-101 and D-102, fire ratings, lockset/closer/handle left unconfirmed.   |
| `02-meeting-rooms.txt`            | Mostly complete standard doors (D-201 to D-203); "Closer not required" is respected.            |
| `03-stair-and-plant-rooms.txt`    | Fire (90 / 60 minute) and smoke doors with seals and mixed hardware (D-301 to D-303).           |
| `04-incomplete-schedule.txt`      | Missing quantities and sizes (D-401, D-402): approval stays blocked until you complete them.    |

The rule-based extractor recognises door marks written as `D-` plus 2–4 digits.

## Drawings — `drawings/`

On the **Drawings** tab upload a file as a new drawing (give it a title) or as the next revision of an existing one.

| File                              | Suggested use                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------ |
| `level-1-door-plan-rev-c.pdf`     | Add to the existing "Level 1 Door Plan" in PRJ-1001 → becomes **Rev C**.        |
| `level-2-door-plan-rev-a.pdf`     | New drawing "Level 2 Door Plan" → **Rev A**.                                    |
| `door-d-101-frame-detail.pdf`     | New drawing "D-101 Frame Detail", related door D-101.                           |
| `door-d-101-elevation.png`        | PNG upload (door elevation).                                                    |
| `corridor-site-markup.jpg`        | JPEG upload (site markup).                                                      |

Then: submit for review → approve (Reviewer) → release (Reviewer). A revision that is not approved cannot be released, and approved revisions can't be edited.

## Files that should be rejected — `invalid/`

| File                | Expected result                                      |
| ------------------- | ---------------------------------------------------- |
| `notes.txt`         | "Only PDF, PNG and JPEG drawings are allowed."        |
| `fake-drawing.pdf`  | Rejected: the content is not a real PDF.              |
| `setup.exe`         | "Executable files are not allowed."                   |
| `oversize-6mb.pdf`  | "File is too large (max 5 MB)." (create it with `npm run samples:oversize`) |

## A new project to create

| Field     | Value                                              |
| --------- | -------------------------------------------------- |
| Reference | `PRJ-1003`                                         |
| Name      | `Eastgate Medical Suite`                           |
| Customer  | `Kestrel Health Developments Ltd`                  |
| Location  | `Columbus, OH`                                     |
| Dates     | any start date, target date a few weeks later      |

Use `02-meeting-rooms.txt` for its specification, upload `level-2-door-plan-rev-a.pdf`, approve the doors, save the costing and create a draft quotation.
