# Contributing to Studienatlas

Thank you for helping. Students plan applications with this site, so correct dates and fees matter more than new features.

## Report wrong program data

Use the report form in the program's details on the site, or open an issue. Give the program's link, what is wrong, and the page of the university that shows the right value. The university's own page wins over every other source.

Please do not send values you cannot link to an official page.

## Change the code

You need Node.js 20 or newer.

```
npm ci
npm run dev
```

Before you open a pull request, all four of these must pass:

```
npm test
npm run typecheck
npm run check-data
npm run build
```

- Keep a pull request to one subject, and say what changes for a student.
- Decisions about dates and fees belong in `src/rules/`, not in components.
- Add a test for what you change. Do not skip or weaken a test to make it pass.
- Unknown values are shown as unknown. Never fill a gap with a guess.

## Change the data

`data/programs.json` holds the programs. [docs/data-format.md](docs/data-format.md) explains the format, and [docs/weekly-check.md](docs/weekly-check.md) explains how a change on a university page is reviewed. The project owner approves every data change.

## License

Your contributions are published under the [MIT license](LICENSE).
