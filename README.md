# PICT RecordSet Section

> **[Read the Pict-Section-Recordset Documentation](https://fable-retold.github.io/pict-section-recordset/)** - interactive docs with the full API reference.

A PICT section that provides basic CRUD views (Create, Read, Update and Delete)
based on stable providers and configurations.

## The Noble Provider

The only thing that's really required for this to operate is a Record/Record
Set provider... and given a Meadow Endpoint, the `/1.0/Entity/Schema` endpoint
can be used to programmatically create a functional provider.

## Quick Filters

A curated, one-interaction filter bar at the top of the filter drawer — the handful of filters people reach for most often (fuzzy-search the title, "added in this range", "added by …"), pre-wired so there's no "Add filter → pick a field → pick a clause type" hunt. Each control writes a real filter clause, so it serializes, applies, and clears like anything in the full list.

**Clever by default.** With no configuration the bar is derived from the entity schema:

| Field present | Quick control |
|---|---|
| `Title` (else `Name`) | fuzzy text |
| `CreateDate` / `UpdateDate` | date range |
| `CreatingIDUser` / `UpdatingIDUser` | entity picker (the related entity) |

**Curated by config.** Set `QuickFilters` on the RecordSet config to control which filters appear, their labels, and their order. Entries are a field name, or an object for a custom label / explicit clause:

```javascript
{
    "RecordSet": "Book",
    "RecordSetMeadowEntity": "Book",
    "QuickFilters":
    [
        "Title",
        "Genre",
        { "Field": "CreateDate", "Label": "Added" },
        { "Field": "CreatingIDUser", "Label": "Added by" }
    ]
}
```

The control type is inferred from the field's clause (text for a string match, a from/to pair for a date range, a [pict-section-picker](https://github.com/fable-retold/pict-section-picker) for an entity reference). A quick clause lives in the same filter state as every other clause (tagged so the full clause list doesn't show it twice), and is removed when its value is cleared.

**Turning it off.** A single record set opts out with `QuickFilters: false`. To make quick filters **opt-in** across a whole app — only record sets with an explicit `QuickFilters` array show the bar — set the filter view's flag once: `pict.views['PRSP-Filters'].quickFiltersAutoDefault = false`.

## Column Chooser

An opt-in, per-record-set "Columns" button above the list table that lets the user show/hide columns. Three tiers of candidates:

- **Curated** — the columns the host declared (manifest `Descriptors` or `RecordSetListColumns`), in declared order. Default visible; a column or descriptor can ship hidden-by-default with `DefaultHidden: true` (proper display name + cell template, one click away).
- **Schema** — every remaining scalar column on the entity (identity/audit fields and blob `Text`/`JSON` columns excluded), listed under "More columns", default hidden, rendered with the generic `{~ProcessCell~}` template (entity-reference `ID*` columns resolve names automatically).
- **Audit** — the identity pair and audit stamps with friendly labels (ID, GUID, Created, Created by, Updated, Updated by, Deleted, Deleted on, Deleted by), listed under "Audit columns", default hidden. The user-reference stamps resolve to user names like any entity column.

```javascript
{
    "RecordSet": "Book",
    "RecordSetListColumnChooser": true,
    "RecordSetListColumns":
    [
        { "Key": "Title" },
        { "Key": "Genre" },
        { "Key": "ISBN", "DefaultHidden": true }
    ]
}
```

Toggling a column repaints only the rows + pagination (the filter bar and its state are never re-rendered). Under `RecordSetListLiteFetch`, showing a schema-tier column whose data wasn't fetched triggers exactly one refetch with the projection widened to include it.

**Persistence.** Choices persist per browser in localStorage (`Column_Meta_{RecordSet}_List`), with a session mirror at `pict.Bundle._ActiveColumnState`. To persist somewhere else (e.g. a per-user server preference), register your own provider as `ColumnDataProvider` **before** `PictSectionRecordSet.initialize()` — the section only registers the built-in one when none exists. The class is exported as `PictSectionRecordSet.ColumnDataProvider` for subclassing.

**Host hook note.** `onBeforeRenderList` is (re-)invoked on every paint, including column-visibility repaints. `TableCells` is rebuilt from pristine candidates each paint so cell-level mutations apply exactly once — but record decoration done in the hook must be idempotent. Cells the hook appends are unmanaged by the chooser: they always render and never appear in the chooser list.

## Show Deleted

Meadow soft-deletes: lists normally return only `Deleted = 0` rows. Set `RecordSetListShowDeletedFilter: true` on a record set to add a **"Show deleted"** checkbox to the filter drawer's footer (next to Clear / Reset / Apply). The switch is a **real clause** — a `RawFilter` referencing the Deleted column (`FBL~Deleted~INN~0,1`), which takes over FoxHound's automatic delete tracking so active and deleted rows enumerate together. Because it's a clause:

- It **serializes into the route URL** (the FilterExperience segment) — reloads and shared links keep it.
- Toggling applies through the normal search flow (the URL always changes, so the fetch always fires).
- **Clear** drops it like any other clause; the drawer's clause list skips it (the checkbox is its face).
- Records and counts stay in sync (both flow through the same clause assembly).

Deleted rows render at reduced opacity (`prsp-row-deleted`), and their default **View** link routes to `/PSRS/:RecordSet/ViewDeleted/:GUID` — a read route whose lookup explicitly includes soft-deleted records (a plain View would find nothing) and which renders a "This record has been deleted" banner above the record. Pair with the audit tier's *Deleted / Deleted on / Deleted by* columns in the column chooser.

## Options

These options change how the module behaves. Each one is off until you set it to `true`, so an app that takes a new version and sets none of them works as it did before. There is one exception, for security: since 1.28.2, [what a link can bring along](#links-with-filters) is limited in every app.

| Option | Set it for | When it is on |
|---|---|---|
| [`RecordSetRejectRefusedWrites`](#refused-writes) | the app or a record set | A save, create or delete that the API refuses counts as failed. The page stays as it is and says why. |
| [`RecordSetReadFreshRecord`](#fresh-records) | the app or a record set | The record page reads the record from the server every time it opens, and what you type stays on the page until you save it. |
| [`RecordSetEscapeText`](#text-as-text) | the app | Text from a record is shown as text, so markup in it is not drawn and a script in it does not run. |
| [`RecordSetSkipRouteResolveOnAdd`](#opening-an-app-at-a-link) | the app | The app decides when the address it was opened at is shown, for example after a sign-in. |
| [`RecordSetReadSuppressEditButton`](#record-page-buttons) | the app or a record set | The record page has no **Edit** button. |
| [`RecordSetReadSuppressDeleteButton`](#record-page-buttons) | the app or a record set | The record page has no **Delete** button. |

Set an option for the whole app in the pict settings, or for one record set in its configuration. When both say something, the record set wins, so `false` on a record set switches off what the app switched on. A record provider that you add yourself does not see the record set's configuration: put `RecordSetRejectRefusedWrites` and `RecordSetReadFreshRecord` among the provider's own options too.

```javascript
const pict = new Pict(
    {
        "RecordSetRejectRefusedWrites": true,
        "RecordSetReadFreshRecord": true,
        "DefaultRecordSetConfigurations":
        [
            { "RecordSet": "Book", "RecordSetType": "MeadowEndpoint" },
            { "RecordSet": "AuditEntry", "RecordSetType": "MeadowEndpoint", "RecordSetReadSuppressEditButton": true, "RecordSetReadSuppressDeleteButton": true }
        ]
    });
```

### Refused writes

*`RecordSetRejectRefusedWrites`, for the app or a record set. Off by default.*

When it is off, `createRecord()`, `updateRecord()` and `deleteRecord()` of the MeadowEndpoints provider resolve with whatever the API answers, also when it refuses. They reject only when there is no answer, or none they can read. After a refusal the pages go on:

- A refused save goes back to the record and says nothing. For about ten seconds after the record was read, the page shows the typed values as if they had been saved, and after that the stored ones.
- A refused delete says "Record deleted".
- A refused create opens the page of a record that does not exist.
- **Reassign & delete** also deletes a record when its related records could not be listed, or when the API refused to change them with a 200.

When it is on, a refusal rejects with an `Error`. Its `message` is the API's reason and its `StatusCode` is the HTTP status. On the pages:

- The edit and create forms stay open with what was typed.
- A refused delete stays on the record page.
- Bulk delete counts the record as failed, keeps it selected and names the reason.
- **Reassign & delete** keeps the record unless all of its related records were moved.
- The association tab and the associate screens count a refused link as failed. The matrix screen goes by the record set of its left table.
- A toast gives the reason. It needs the [pict-section-modal](https://github.com/fable-retold/pict-section-modal) view, registered as `Pict-Section-Modal`. Without that view the reason only goes to the log.

A status above 299 is a refusal. So is an answer that has an `Error` and no ID of the record, which is what `meadow-endpoints` sends when it is set to `SendErrorStatusCodes: false`.

Before you switch it on, look for code of your own that calls one of these methods, or a page's `save()`, and then reads `result.Error`. It has to catch the rejection instead. The **Save** button waits for nothing, so a refused save also reaches the browser as an unhandled rejection, as a save does today when the server is gone.

### Fresh records

*`RecordSetReadFreshRecord`, for the app or a record set. Off by default.*

When it is off, the record page takes the record from the entity provider's cache if it was read in the last ten seconds or so, and the edit form writes into that cached record. What was typed and then cancelled can therefore still show for a moment, on this page and on others that show the record.

When it is on, the page reads the record from the server every time it opens, and the form works on a copy. An answer that comes after the user has gone on to something else is dropped. When the record cannot be read, a toast says why and the page stays as it was. After a save, that is the form, although the record was saved.

Use it together with `RecordSetRejectRefusedWrites`. With only that one, **Cancel** after a refused save shows the refused values until the cache lets go of them. With only this one, a refused save shows the stored values again without a word.

With a record provider of your own, the page takes a copy (as JSON) of what your `getRecordByGUID()` returns. If that method has a cache, it has to read the record again after a save.

### Text as text

*`RecordSetEscapeText`, for the app. Off by default.*

When it is off, what a record says is written into the page as HTML. Markup in it is drawn, `&amp;` reads as `&`, and a value such as `<img src=x onerror="…">` runs in the browser of whoever opens the page. What comes with a link is text in every app, with or without this option: see [Links with filters](#links-with-filters).

When it is on, the pages of this module show the text as it is stored:

- List and dashboard cells without a template of their own, including computed columns and the names of linked records.
- The heading of the record page, and the GUID and the users' names in its **Details**.
- The keys in a JSON column.
- The names, chips and values on the association tab, and the chips in its search box.
- The tables of the bulk delete, associate, matrix and unlink screens, and the names of the records that **Reassign & delete** replaces.
- Filters: the values to choose from, and the linked records that are found and chosen.
- The rows of a filter that has the picker as its input. The column in the `EntityTag` of its `PictForm` is a part of the name there, instead of a badge. The names of that column and of the `TextField` next to it cannot hold `(`, `[`, `.` or `:`, because these have a meaning of their own in a template.
- A column that a user pins to the rows of a search box with [field decoration](#field-decoration-picker-row-disambiguation).
- The addresses on a preview card, and the parts of it that are given as the name of a field.
- A record's GUID in the address of a link to it.

An ID or a key also reaches the script of a button as it is stored, and cannot end that script. The Basic and Tab record pages leave out the HTML comment that holds the page's data. A link on a preview card has no address when that would be a script (`javascript:`), unless the `Route` or `URL` that you gave the card starts with `javascript:`.

Set the option before the app starts. Preview cards, computed columns and some of the pages read it only once, when they are made.

If your records hold markup that should be drawn, or your code puts some into them (for example in `onBeforeRenderList()`), leave this option off, or give those columns a `ValueTemplate` with `{~D:…~}`. The list and the dashboard then draw it. The other places above, such as the bulk delete screen, the association tab and the heading of the record page, still show it as text.

#### Templates of your own

A template of your own is written as it is, because its markup is yours. What its tags write is markup as well, until you put `RecordText:` in front of a tag and leave the rest as it is: `{~D:Record.Payload.Title~}` becomes `{~RecordText:D:Record.Payload.Title~}`. That works for every tag that writes a value, and it follows the option. Do it in:

- The `ValueTemplate` of a column, and the `Template` of a column on one of the association screens.
- `RecordSetListExtraColumnRowTemplate`, and the templates of a link that you add to the rows. `pict.PictSectionRecordSet.addRecordLinkTemplate()` takes the hashes of two registered templates, one for the name and one for the address, so change the tags in those.
- The parts of a preview card that hold a `{~…~}` tag. Cards are in `RecordCards` in the pict settings, or are added with `registerCard()` of the `RecordSetCardManager` provider. On a card that is opened with `{ Rich: true }`, the `Title` and the `Subtitle` are text as a whole. `RecordText:` does no harm in them, but in a template that they use, it makes `Salt & Pepper` read `Salt &amp; Pepper`.
- A template of this module that you replaced. Some of the module's own are different when the option is on. To see one, leave yours out, open its page with the option on, and print `pict.TemplateProvider.getTemplate('PRSP-…')`. Then write yours the same way. For the script in an attribute they have two more tags: `RecordScriptText:` writes the inside of a text, for a place between quotes, and `RecordScriptArgument:` writes a number, or a text with its quotes. The templates of the filters have `PRSP-Text:` and `PRSP-ScriptArgument:` in these places, which are safe with and without the option: see [Links with filters](#links-with-filters).
- A template that is used inside one of these, with `{~T:…~}`, `{~TS:…~}` or `{[AppData.…]}`. Do not use a column of a record that way: `{[Record.Note]}` makes a template of its text, with its markup and its tags.

Leave `{~ProcessCell:…~}` and `{~RecordCard:…~}` as they are: they follow the option by themselves. Leave the `TextTemplate` of a picker as it is too. A picker escapes the name by itself, so with `RecordText:` in it, `Salt & Pepper` can read `Salt &amp; Pepper`.

In some places there is nothing to change. Every `{~…~}` tag writes text there when the option is on, whatever the template says:

- The addresses on a preview card (`Image`, `Route` and `URL`) and the script in its `Handler`. On a card that is opened with `{ Rich: true }`, no tag in a `Handler` is evaluated.
- The `ExternalRecordDisplayTemplate` of a filter, because a link brings the names of the chosen records along. Only a script in it, or an attribute without quotes, needs a change: see [Filter views and templates of your own](#filter-views-and-templates-of-your-own).
- The chips of `ChipFields`. They are text as a whole, so markup in the `Label` or the `Template` of a chip is shown as text too.

There, a tag that writes markup, such as `{~RecordCard:…~}`, `{~I:…~}` or `{~T:…~}`, shows that markup as text. If one of these uses another template, leave the tags in that one as they are too, or `Salt & Pepper` can read `Salt &amp; Pepper`. In the script of a `Handler`, a tag gives a number or the inside of a text, so write the quotes around a text yourself: `openBook('{~D:Record.GUIDBook~}', {~D:Record.IDBook~})`.

In two places `RecordText:` is not enough:

- A script in an attribute, such as `onclick="openBook('…')"`. The browser undoes the escaping before it runs the script. Put the value in an attribute of its own and let the script read it: `<button data-guid="{~RecordText:D:Record.Payload.GUIDBook~}" onclick="openBook(this.dataset.guid)">`.
- An address that comes from a record as a whole, such as `<a href="{~RecordText:D:Record.Payload.Website~}">`. It can be a script too, so check that it starts with `https://` before you write it, for example in `onBeforeRenderList()`. The list and the dashboard each have one, and the rows are at `pRecordListData.Records.Records`.

A `DisplayTitle` that you set in `onBeforeRenderRead()` is written as you give it. The one you receive there is already escaped.

An entity picker of your own, made with `createEntityPicker()` of [pict-section-picker](https://github.com/fable-retold/pict-section-picker), draws its chips (`EntityTag`, `EntityTags`) and pinned columns as HTML. Pass its configuration through `pict.PictSectionRecordSet.applyRecordText(config)` first, and they follow the option. A configuration with a `MapRecord` of its own is left as it is, so your `MapRecord` has to escape the `Tag` and `Tags` it returns, for example with `pict.parseTemplate('{~RecordText:D:Record.Country~}', pRecord)`. With `AllowFieldDecoration: true`, the columns that a user pins are read from the `Record` it returns, so return a copy with its texts escaped there as well. `OnChange` then gets that copy.

#### Templates in the value of a filter

Before pict asks the server, it evaluates a template in the value of a filter, such as `{~D:AppData.Year~}`. One that came with a link is not evaluated in any app, unless a filter in your configuration has the same value or, without this option, a filter that is on. With this option on, no other template is evaluated either: what a user types, and what your code gives a filter while the app runs, is looked for as it is.

#### Forms of your own

[pict-section-form](https://github.com/fable-retold/pict-section-form) draws the fields of a form from a manifest of your own, and this option does not change it. Most of its input types show a value as text. `HTML`, `Markdown`, `RichText`, `Diagram`, `Templated`, `TemplatedEntityLookup`, `DisplayOnly`, `Chart` and the layers and panels of a `Visualization` write it as HTML, `Link` makes it an address, and a `Picker` writes the column in its `EntityTag` as HTML. Use them only for columns whose text you trust. The templates of `Templated`, `TemplatedEntityLookup` and `Visualization` can write text with `{~RecordText:…~}`.

### Links with filters

*For every app, since 1.28.2. There is no option for this.*

The address of a list, a dashboard or the bulk delete page holds the filters that are on, and a filter there brings its label, templates and input along. Anybody can write such a link and send it to somebody who uses your app. Before 1.28.2 a link could run a script that way, with the rights of whoever opened it. Now a link says what to look for, and the rest comes from your app.

There is nothing for you to do if your app only uses the filter bar, the filter views and the templates of this module and the input types of pict-section-form, has all of its filters in its schema and its configuration, and has no code of its own that reads the filters that are on.

**What a link looks for** can be any text, and the server is asked for that text as it is. On the page, a character in it that could begin a tag, a template or a script becomes one that looks like it:

| In the link | On the page |
|---|---|
| `<b>` | `＜b>` |
| `{~D:Record.Name~}` | `｛~D:Record.Name~}` |
| `&lt;` | `＆lt;` |
| `javascript:` at the beginning | `javascript：` |
| `[a](b)`, a link in Markdown | `［a](b)` |

Other texts stay as they are, such as `R&D`, `<5 mm`, `O'Brien` or `{"Name": "x"}`. When a text in JSON hides one of the above, as `"\u003cb>"` does, or has quotes, brackets or the like in the name of a field, its first character becomes a look-alike, and it is not JSON any more.

The chosen records come with the link too, so all of this goes for their names and IDs as well. In the names of their columns, every sign but `+`, `,`, `-`, `.`, `/`, `:` and `_` becomes a look-alike, so a template does not find a column such as `Price $`. A picker looks up the name of a chosen record by its ID as the page has it. When that ID has a look-alike in it, the picker shows the ID instead of the name.

What somebody types on the page stays as it is, until the page is loaded again. While there is a look-alike in the same box, though, all of its text counts as the link's from the next search on.

In a date, a number or a yes or no, all punctuation but `.`, `,`, `+`, `-`, `/`, `_` and a `:` after a digit becomes a look-alike. That goes for a filter with one of the module's types for these, such as `DateRange` or `NumericMatch`. It also goes for one with a view of your own, when your configuration has filters with that view and all of them are for dates, numbers or yes and no.

**The rest of a filter:**

- Templates, the input for a value, the labels of the choices and the address that a search goes to are those of the filter in your app that has the same `FilterKey` (the column) and `ClauseKey` (the name of one filter for it). An `ExternalRecordDisplayTemplate` or an `EntityListEntryTemplate` that only writes columns with `{~D:…~}` tags, such as `{~D:Record.Data.Name~}`, is taken from the link when your app has no such filter, or when that filter has no template.
- In the label, the display name and the placeholder, `<`, `>`, `{`, `}`, `\`, quotes and backticks become characters that look like them, and so does an `&` without a space after it. `Author's` reads `Author’s`.
- Any other setting, such as the name of a column, loses these characters, every `&`, and `(`, `)` and `^`. The name of a table loses `/` and `:` too.
- A setting with a quote, a backtick, `<`, `>`, `{`, `}`, `&` or `\` in its own name is left out.
- In the `Hash` of a filter, a space and all punctuation but `-`, `_`, `.`, `:`, `[` and `]` become a `_`. If your code looks for a filter by its `Hash`, use only letters, digits and these six characters in it.
- A filter that your app does not have still applies.

What one of your filters has in the same setting stays as it is, so a label of yours keeps its markup. That goes for the filters in your configuration and for those that are on.

#### Filters that your code adds

A filter that your code adds while the app runs works as before until the page is loaded again, or until the page has made 200 other addresses with filters. Then it is a filter from a link, as it is for somebody who gets the address. It has no markup, no templates, no input (`PictForm` and `DataType`), no labels for its choices (`OptionLabels`) and no address to search at (`URLPrefix`) of its own any more, and a template in its value is not evaluated. Its chosen records have no names then, unless its template only writes columns with `{~D:…~}` tags. With `RecordSetEscapeText` on, the filter also loses these when somebody removes it and comes back to it, with the Back button or as a saved filter.

The browser keeps a saved filter, the default one and the last used one as addresses too, so the same goes for these.

If your app adds such filters, or writes links with them, put them into its configuration as well. In the pict settings, `FilterCriteria` can have them under any name:

```javascript
"FilterCriteria":
{
    "AddedByCode":
    [
        { "FilterKey": "Genre", "ClauseKey": "MyGenre", "FilterByColumn": "Genre", "Type": "StringMatch", "ExactMatch": true, "Label": "<b>My genre</b>", "Value": "{~D:AppData.Genre~}" }
    ]
}
```

When you only know such a filter while the app runs, call `pict.providers.FilterManager.addFilterCriteria('AddedLater', [ … ])` with it before the page opens. The call replaces what is there under that name, also from the settings, so use a new name for each call. When somebody opens the app at such a link, the page opens while the app initializes. If you have to fetch the filter first, let the app wait: see [Opening an app at a link](#opening-an-app-at-a-link).

**Add filter** does not offer these. A filter that it should offer can be in the `RecordSetFieldFilterClauses` of a record set, in a list under the name of its column: `"RecordSetFieldFilterClauses": { "Genre": [ { … } ] }`. Give it a `DisplayName` as well, because **Add filter** shows that and not the `Label`. Your list takes the place of the filters that the module makes for that column.

#### Filter views and templates of your own

What a link looks for also reaches the code that you wrote. It can no longer begin a tag or a template there, but a quote in it is still a quote, so your code can still let a script through. Check these places:

- **An attribute in a template**, such as `title="{~D:Record.Value~}"`. A quote ends it, and what follows can be a script. Write `title="{~PRSP-Text:D:Record.Value~}"`, always with quotes around the tag. For an attribute in quotes, the module does this for you in the `Templates` of a view that extends one of its filter views, when the element begins in the same template, with its `<` and its name. What a tag writes can then no longer end the attribute, not even with a quote in the template that a `{~T:…~}` or a `{~TIf:…~}` calls. If yours does that to add another attribute, move the tag behind the quote, or use `{~NE:…~}`, which still can. In a template that only has the attribute, such as the one that the moved tag calls, the module does nothing: write `PRSP-Text:` there yourself.
- **The text in the search box of a filter for linked records**, `{~D:Record.SearchInputValue~}`. Leave it as it is in the `value` of a box: the module has escaped that one already. Do not write it into a script. Let the script read the box.
- **A script in a template**, such as `onclick="find('{~D:Record.Value~}')"`. Write `onclick="find({~PRSP-ScriptArgument:D:Record.Value~})"`, without quotes around the tag. It gives a number, or a text with its quotes. `PRSP-Text:` is not enough here, because the browser undoes the escaping before it runs the script.
- **The `ExternalRecordDisplayTemplate` of a filter**, which gets the chosen records from the link. The module takes care of the attributes that are in quotes. Put quotes around the others, and write the scripts as above.
- **A filter template of the module that you replaced** (`PRSP-Filter-…`). Compare yours with the one in this version, and take over its `PRSP-Text:` and `PRSP-ScriptArgument:` tags.
- **Any other code that makes HTML** from the filters that are on, such as an input type of your own for pict-section-form. Escape the quotes in it.
- **A filter bar of your own, or an override of `deserializeFilterExperience()` or `serializeFilterExperience()`.** The first of these two methods checks a link. The second writes into an address what the link looked for, without the look-alikes, and remembers which addresses the page has made. Call the method of the module in your override, and hand all of its parameters on. In a filter bar that does not extend the one of the module, nothing is checked.

Keep what to look for under `Value`, `Values`, `StringArrayValue`, `SelectedValues`, `SearchInputValue` or `Options`. Under any other name it loses characters, as the name of a column does.

A page of your own can turn on the filters of its address through the filter bar, in the handler of its route: `await pict.views['PRSP-Filters'].applyFilterExperience(pRoutePayload.data?.FilterExperience, 'Book')`. When there are none in the address, those that are on stay on, as in the list.

#### Code that reads the filters

Code that reads the filters that are on, or the `FilterClauses` of a saved filter, gets the text as the page has it, so `＜b>` for a `<b>` that came with a link. An invisible character stands behind each look-alike, so this text is equal neither to `<b>` nor to a `＜b>` that somebody types. Do not compare it with the texts of the records: let the server do that.

For a request, such as the one for an export, let the provider of the record set ask, because it looks for the text of the link:

```javascript
const tmpProvider = pict.providers['RSP-Provider-Book'];
const tmpRecords = (await tmpProvider.getRecords({ RecordSet: 'Book', FilterString: tmpFilterString, Offset: 0, PageSize: 1000 })).Records;
const tmpCount = (await tmpProvider.getRecordSetCount({ RecordSet: 'Book', FilterString: tmpFilterString })).Count;
```

- Name the record set in both. Without it, the filters of the record set that is called like the entity apply, or none.
- The `FilterString` is what somebody typed into the search box of the list, the order of its rows, or the `RecordSetDefaultFilter`. The list gives it to `onBeforeRenderList()` as `pRecordListData.FilterString`. Hand it on as it is. Without it, the export can have more records than the list.

#### Record sets in an address

`/PSRS/:RecordSet/LoadDynamic/:Entity` only loads a record set when both names consist of letters, digits, spaces, `.`, `-` and `_`, and neither is a name that every JavaScript object has, such as `constructor`. It does not replace a record set that your app has.

### Opening an app at a link

*`RecordSetSkipRouteResolveOnAdd`, for the app. Off by default.*

Every page of the module has an address, such as `#/PSRS/Book/List`. When it is off, adding the list and dashboard routes shows the page at the address the app was opened at. That also happens when [pict-router](https://github.com/fable-retold/pict-router) was told to wait.

An app with a sign-in has to wait until somebody is signed in. It sets this option, tells pict-router to wait too, and opens the address itself once it is ready:

```javascript
// In the pict settings
"RecordSetSkipRouteResolveOnAdd": true,
"RouterSkipRouteResolveOnAdd": true

// After the sign-in
if (!pict.providers.PictRouter.navigateCurrent())
{
    // No address: show the app's home page
}
```

Instead of the `RouterSkipRouteResolveOnAdd` setting, the `PictRouter` provider can have `SkipRouteResolveOnAdd: true` among its options. Without the `navigateCurrent()` call the page stays empty. After a sign-out, reload the page: `navigateCurrent()` draws nothing at an address that is already open.

### Record page buttons

*`RecordSetReadSuppressEditButton` and `RecordSetReadSuppressDeleteButton`, for the app or a record set. Off by default.*

The record page has an **Edit** and a **Delete** button. These options hide one or both, for example when a table is read-only. They hide the button and nothing else: the edit form still opens at `/PSRS/:RecordSet/Edit/:GUID`, so the server has to refuse the writes it does not want.

In a button bar of your own they hide the elements with the IDs `PRSP-Read-EditButton` and `PRSP-Read-DeleteButton`.

### What 1.28.0 changes without an option

Two things that threw an error now work:

- Once a list had been shown, its columns could not be written as JSON ("Converting circular structure to JSON"), and neither could the configuration or the manifest they come from. When the columns were given as objects, a record page opened from the list stayed blank. With `LogNoisiness` above 0, every list ended in that error; now it writes its data to the log.
- The `{~ProcessCell:~}` tag threw an error in a template that was parsed without a callback. It now returns the value.

### What 1.28.1 changes

`RecordSetEscapeText` now covers the whole module. In 1.28.0 it did not reach these places, which still took a text as HTML or as part of a script:

- The chips and pinned columns of the search boxes, the preview cards, and the bulk delete, associate, matrix and unlink screens.
- The keys in a JSON column, the text in the boxes of the filters, and the names of saved filters.
- The filters in a link, and the name of a record set in one.

If your app has the option on already, some of its own settings work differently now:

- `ExternalRecordDisplayTemplate` writes text, and so do the tags in an address or a script on a preview card.
- The column in the `EntityTag` of a filter with the picker is a part of the name instead of a badge.
- Markup in the `Label` or the `Template` of a chip shows as text in the search boxes too.
- A template in the value of a filter that your code adds is not evaluated. When the page is opened again from its address, that filter also loses its markup and its templates.

Without the option nothing changes.

### What 1.28.2 changes

In every app, without an option:

- A link can no longer run a script in the pages of this module. Before, somebody could write a link to a list, a dashboard or the bulk delete page that ran one in the browser of whoever opened it, with that person's rights. All earlier versions with filters in the address have this fault, and so does 1.28.1 without `RecordSetEscapeText`. With that option, 1.28.1 has it only when your app has one of these:
  - a filter view, a filter template or an input type of its own
  - an address, a script or an attribute without quotes in the `ExternalRecordDisplayTemplate` of a filter
  - other code that makes HTML from the filters that are on
  - a filter with an input that writes its value as HTML, as an address or into a script, such as `DisplayOnly`, `Link` or `ObjectEditor`
  - a template of its own for the list or the dashboard that shows the offset or the page size, such as `{~D:Record.Offset~}`
- A filter from a link can look different. When it looks for `<b>`, the page shows `＜b>`, and a quote in its label becomes a curved one. [Links with filters](#links-with-filters) has all of these changes.
- Your own code can still let a script through. Read [Filter views and templates of your own](#filter-views-and-templates-of-your-own) if your app has a filter view, a filter template, a filter bar or an input type of its own, a script or an attribute without quotes in the `ExternalRecordDisplayTemplate` of a filter, or other code that makes HTML from the filters that are on.
- Code that reads the filters that are on, for example for an export, gets what a link looks for as the page shows it. Read [Code that reads the filters](#code-that-reads-the-filters).
- A filter that is not in your configuration loses its markup, its templates and its input when the page is loaded again, and so does one in a link that your app makes. Read [Filters that your code adds](#filters-that-your-code-adds).
- The bulk delete page can list fewer records when it is the first page that is opened. If a filter in its address has something that the page has to compare with the filters of your app, such as a quote in its label, it lists only the records of the default dates (`DefaultRelativeDays`) that its filters show. Before, it listed those of all dates.
- When somebody opens another address of the same record set while a page still loads, the filters of the later address are on. Before, those of the earlier one could take their place.
- The GUID in the address of a record page is text too, in the heading and in the HTML comment that holds the page's data. The offset and the page size in the address of a list or a dashboard bring no markup into a template of yours that shows them.
- `/PSRS/:RecordSet/LoadDynamic/:Entity` refuses names with other characters than letters, digits, spaces, `.`, `-` and `_`, names that every JavaScript object has, such as `constructor`, and the name of a record set that your app has.
- An address with `__proto__` as its record set no longer writes into every object of the page.
- A quote in the box of a quick filter, or in the search box of a filter for linked records, no longer cuts the text short. A `<` in the name of a saved filter shows as it was typed.
- A linked record can be chosen in a filter when its ID is a text. **Select** and **Remove** threw an error before.
- A filter whose type has no view, such as a `RawFilter` that your code adds, is shown as text, with everything in it. Before, markup in it was drawn.
- A template that you call inside of `RecordText:`, as in `{~RecordText:T:MyTemplate~}`, finds the same records under `Context[…]` as in a call without it. In 1.28.1 the record of the outer template was in there once more.

With `RecordSetEscapeText` on, these things are different from 1.28.1 too:

- A label from a link shows characters that look like the ones it may not have. In 1.28.1 it lost them.
- What a link looks for stayed as it was in 1.28.1, also in a filter for a date or a number. Now it changes as described under [Links with filters](#links-with-filters), as it does without the option.
- A filter that your app does not have shows its chosen records, and the choices in its search box, with the template of the link when that only writes columns. In 1.28.1 it had no template, so the names were empty, and a picker showed its own.
- In the `Hash` of a filter from a link, a space and all punctuation but `-`, `_`, `.`, `:`, `[` and `]` become a `_`. The name of a table loses `/` and `:`.
- What is said above about the default dates of the bulk delete page goes for every address with filters.
- In the `Templates` of a view of your own that extends one of the module's filter views, the module's tag for the ID of a linked record, `{~DVBK:Record.Data:Record.Payload.ExternalFilterTableLookupColumn~}`, writes an argument into a script, also when your template has quotes around it. So a number is a number there, and in 1.28.1 it was a text. Only in quotes right after `(event, ` it is still a text. Any other tag writes the ID as before.

## Associations (joined-entity management)

First-class, opt-in UI for managing many-to-many **joins** (the `XxxYyyJoin` convention — a join row with its own `ID<Join>` plus an `ID<X>` and `ID<Y>`). Three interfaces, all driven by light configuration:

- **Association Editor** — a small embeddable widget added as a **read-view tab**: a searchable picker of the other entity (already-joined rows culled out) + an explicit **Add** button, over a list of the current associations, each removable. Opt Book→Authors and Author→Books in *independently*; `PickerMode` (`single`/`multi`) is per-tab.
- **Bulk Associate screen** — a single-anchor page (`/PSRS/:RecordSet/Associate/:Association`): pick one anchor record, multi-select many other-side records, create all the joins at once.
- **Matrix (cross-link) screen** — a dual-**table** page (`/PSRS/AssociateMatrix/:Association`) for linking complex records: each side is a record table with **configurable columns** (`TableColumns`, plus a per-table **Columns** chooser the user toggles — saved in localStorage), checkbox rows, and per-table search. Multi-select on both sides; a live stats header counts the **cross-product** (every left × every right); "Link selected" creates them all, skipping existing pairs.
- **Bulk Unlink screen** — the removal counterpart (`/PSRS/AssociateUnlink/:Association/:AnchorRecordSet`): pick a specific book *or* store, see all its current links in a selectable table (same columns/chooser/search + select-all), check rows, and "Unlink selected" deletes those joins together.

Define each join **once**, symmetrically, in a top-level `Associations` registry; then opt in per record set via a `RecordSetReadTabs` entry of `"Type": "Association"` (with `"ReadLayout": "Tab"` or `"Split"`) and/or a `RecordSetBulkAssociations` entry. With `Split`, the record stays in a resizable left pane and the association tabs sit top-right, opening to the record alone until you pick a tab. The picker comes from [pict-section-picker](https://github.com/fable-retold/pict-section-picker) and remove-confirmation from [pict-section-modal](https://github.com/fable-retold/pict-section-modal) (both soft dependencies, reached by provider hash). See the bookstore example for the full wiring (`Book`↔`Author` tabs both sides; `Book`↔`BookStore` catalog tabs + the "Assign Books to Store" bulk screen + the "Bulk Link" matrix screen), and `CLAUDE-pict-section-recordset.md` for the config reference and the `RecordSetAssociationManager` API.

## Field Decoration (picker row disambiguation)

The entity pickers this module builds — the **Association Editor** add-control, the **entity quick-filters**, and the **Bulk Delete** replacement picker — can grow a small **⚙** that lets a *user* pin an extra record column onto every dropdown row, as a badge. When a search returns six firms all named "Volkert", pinning `VendorCode` turns the six identical rows into `Volkert · 310009258`, `Volkert · 310009999`, … The choice is the user's, remembered in `localStorage` (keyed by entity), and unobtrusive — the ⚙ only appears where you opt the entity in. The rendering lives in [pict-section-picker](https://github.com/fable-retold/pict-section-picker)'s `AllowFieldDecoration`; this module owns the **policy** of where it's offered.

**Opt-in, module-wide.** One `FieldDecoration` policy on the app settings drives every entity picker the module makes:

```javascript
"FieldDecoration":
{
    "Global": false,                                   // decorate every entity picker
    "Entities":
    {
        "Organization": true,                          // opt one entity in
        "Contract": { "IgnoreFields": [ "IDVendor" ] },// opt in + hide extra columns from the ⚙ chooser
        "Invoice": false                               // opt out (even when Global is true)
    },
    "IgnoreFields": [ "IDCustomer" ]                   // hidden on every decorated picker (business noise)
}
```

An entity value of `true` opts it in, `false` opts it out, and an object opts it in and contributes its own `IgnoreFields`. The picker widget already hides the value / text / audit columns on its own; the policy adds its `IgnoreFields`, the entity's `IgnoreFields`, and `GUID<Entity>` (the one system column the picker does not auto-hide). Resolved per entity by `PictSectionRecordSet.resolveFieldDecoration(pEntity)` → `{ Enabled, IgnoreFields }`, and stamped onto each picker config by `applyFieldDecoration(pConfig, pEntity)`. A caller passing explicit `AllowFieldDecoration` in a picker override still wins over the policy.

## Related Packages

- [pict](https://github.com/fable-retold/pict) - MVC application framework
- [pict-view](https://github.com/fable-retold/pict-view) - View base class
- [pict-provider](https://github.com/fable-retold/pict-provider) - Data provider base class
- [pict-section-form](https://github.com/fable-retold/pict-section-form) - Form section component
- [pict-section-picker](https://github.com/fable-retold/pict-section-picker) - Searchable entity picker (the association add control)
- [pict-section-modal](https://github.com/fable-retold/pict-section-modal) - Modal/confirm dialogs and toasts (association remove confirmation, the reason a write was refused)

## License

MIT

## Contributing

Pull requests are welcome. For details on our code of conduct, contribution process, and testing requirements, see the [Retold Contributing Guide](https://github.com/fable-retold/retold/blob/main/docs/contributing.md).
