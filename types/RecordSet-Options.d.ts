/**
 * The options that change what this module does. Each is off until an app asks for it, so an app that takes a new version
 * and asks for nothing works as it did before. The README lists them under "Options".
 *
 * What comes with a link is the exception. Anybody can make a link to a page of an app, so nothing in it is markup, a script or
 * a template in any app: see lookAlike() and what follows it.
 */
/**
 * Whether an option is on. The record set's own configuration decides when it says anything, true or false; otherwise the
 * app's settings do.
 *
 * @param {any} pPict - The pict instance, for the app's settings.
 * @param {string} pOption - The option, e.g. 'RecordSetReadFreshRecord'.
 * @param {Record<string, any>|string} [pRecordSet] - The record set's configuration, or its name. Left out for an option that
 *   only the whole app can have.
 * @return {boolean}
 */
export function isOptedIn(pPict: any, pOption: string, pRecordSet?: Record<string, any> | string): boolean;
/**
 * Something a record says, for a place in a page's markup: as it is, or escaped for an app with RecordSetEscapeText, so that
 * it shows as it was typed.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pValue - The value.
 * @return {any}
 */
export function recordText(pPict: any, pValue: any): any;
/**
 * A field of a record, for a template that writes it with {~D:~}: as recordText() gives it. That tag shows nothing for a value that
 * is missing, so a missing one stays missing.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pValue - The value.
 * @return {any}
 */
export function recordFieldText(pPict: any, pValue: any): any;
/**
 * A value for the script of an attribute, between quotes, such as the ID in onclick="…toggleRow('…')": as it is, or for an app with
 * RecordSetEscapeText with \uXXXX for every character that could end the string. Escaping it as HTML does not help there, because the
 * browser undoes that before it runs the script. The script gets the value itself.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pValue - The value.
 * @return {any}
 */
export function recordScriptText(pPict: any, pValue: any): any;
/**
 * A value that is an argument in the script of an attribute, without quotes, such as the ID in onclick="…removeItem(5)": as it is, or
 * for an app with RecordSetEscapeText as a string, unless it is a number.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pValue - The value.
 * @return {any}
 */
export function recordScriptArgument(pPict: any, pValue: any): any;
/**
 * A value in a filter that pict sends: as it is, or encoded for an app with RecordSetEscapeText. pict evaluates the templates in a
 * filter before it sends it, and an encoded value has none. The server decodes it.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pValue - The value.
 * @return {any}
 */
export function recordFilterText(pPict: any, pValue: any): any;
/**
 * A template of the app, for a place where no tag may write markup, such as an address: as it is, or for an app with
 * RecordSetEscapeText with RecordText: in front of every tag, so that each writes text.
 *
 * {[AppData.Title]}, which stands for the template at that address, becomes {~RecordText:[AppData.Title]~}. That tag treats the tags
 * in the template the same way.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pTemplate - The template, if there is one.
 * @return {any}
 */
export function recordTextTemplate(pPict: any, pTemplate: any): any;
/**
 * A script of the app that is a template, the same way with RecordScriptText:. What a tag in it writes can stand between quotes, or
 * without them when it is a number.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pTemplate - The template, if there is one.
 * @return {any}
 */
export function recordScriptTemplate(pPict: any, pTemplate: any): any;
/**
 * A value that is part of the ID of an element: as it is, or for an app with RecordSetEscapeText in letters, digits, "-" and "_" only.
 * Different values stay different, so the element can still be found by it.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pValue - The value.
 * @return {any}
 */
export function recordElementID(pPict: any, pValue: any): any;
/**
 * A cell of a table on the association screens: what a template of the column makes of a record, or the column's field as text.
 *
 * An app with RecordSetEscapeText also gets a `Title`, for the title attribute of the cell. That is the text without the markup of
 * a template, which would end the attribute.
 *
 * @param {any} pPict - The pict instance.
 * @param {Record<string, any>} pColumn - The column, with a Key and maybe a Template.
 * @param {Record<string, any>} pRecord - The record.
 * @return {{ Value: any, Title?: any }}
 */
export function recordCell(pPict: any, pColumn: Record<string, any>, pRecord: Record<string, any>): {
    Value: any;
    Title?: any;
};
/**
 * The templates of a view, with the text of each changed. An entry without a text stays as it is: pict-view writes that one into the log.
 *
 * @param {any} pTemplates - The templates.
 * @param {(pText: string, pHash: string) => string} fChange - Gives what the text of a template becomes.
 * @return {any}
 */
export function mapTemplates(pTemplates: any, fChange: (pText: string, pHash: string) => string): any;
/**
 * A text with others in the place of some pieces of it.
 *
 * @param {string} pText - The text.
 * @param {Array<Array<string>>} pPieces - Each piece, and the one in its place.
 * @return {string}
 */
export function replacePieces(pText: string, pPieces: Array<Array<string>>): string;
/**
 * The templates of a view in an app with RecordSetEscapeText: with others in the place of some pieces of them.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pTemplates - The templates.
 * @param {Array<Array<string>>} pPieces - Each piece, and the one in its place.
 * @return {any} Without the option, the templates as they are.
 */
export function recordTemplates(pPict: any, pTemplates: any, pPieces: Array<Array<string>>): any;
/**
 * A template of the app, for a place that shows the whole of what it gives as text, such as a choice in a search box. There
 * {~RecordText:…~} would escape what a record says a second time, and an & would show as &amp;. So it counts as the tag inside it.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pTemplate - The template, if there is one.
 * @return {any}
 */
export function textTemplate(pPict: any, pTemplate: any): any;
/**
 * A copy of a value with every text in it changed, also those in its objects and arrays.
 *
 * @param {any} pValue - The value.
 * @param {(pText: string) => any} fChange - Gives what a text becomes.
 * @param {(pName: string) => string} [fChangeName] - Gives what the name of a field becomes. Left out, the names stay.
 * @param {Map<any, any>} [pCopies] - The copies made so far. The app's code can put an object into a filter that has itself in it.
 * @return {any}
 */
export function mapTexts(pValue: any, fChange: (pText: string) => any, fChangeName?: (pName: string) => string, pCopies?: Map<any, any>): any;
/**
 * A text from outside the app that ends up in places of every kind, such as the hash of a filter in a link: without the characters
 * that mean something in markup, in a script or in a template.
 *
 * @param {any} pValue - The value, which can be an object or an array with such texts.
 * @return {any}
 */
export function plainText(pValue: any): any;
/**
 * A character of ASCII as another one that looks like it, and means nothing in markup, in a script or in a template.
 *
 * @param {string} pCharacter - The character.
 * @return {string}
 */
export function lookAlike(pCharacter: string): string;
/**
 * The same for a text that a person reads, such as the label of a filter in a link. It has a look-alike in the place of each of those
 * characters, so that it says the same. An & with a space after it can stay.
 *
 * @param {any} pValue - The value, which can be an object or an array with such texts.
 * @return {any}
 */
export function plainLabel(pValue: any): any;
/**
 * A date, a number or a yes or no that a link brings. An app's own view can write such a value into its page as it is. So all punctuation of ASCII
 * but . , : + - / and _ becomes a look-alike, and so does a : without a digit in front of it, as in "javascript:".
 *
 * @param {string} pText - The text.
 * @return {string}
 */
export function plainNumber(pText: string): string;
/**
 * Something that an address says, for a place in a page's markup: as text. This one does not wait for an option, because an address can
 * come from anybody. Without RecordSetEscapeText an & stays as it is: it makes no markup by itself, and the page shows it as before.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pValue - The value.
 * @return {any}
 */
export function linkText(pPict: any, pValue: any): any;
/**
 * What a filter in a link looks for. It can be any text, so it stays as it is, except where it could be more than text: the < of a tag, the { of
 * a template, the & of a character reference, the : of a "javascript:" that it begins with and, in a text with a link in Markdown, every [ become
 * a look-alike.
 *
 * So the text can go anywhere in the page from here: into another filter, into an input that writes HTML, into a template or code of the app's own.
 * It can come back from a box there, too, where a page shows a character reference as its character. originalText() gives it as it was, for a
 * request and for an address.
 *
 * It can be an object, too, or one in JSON. The name of a field in it is a name, and an input for objects can write that into its scripts. So in one,
 * everything that means something there becomes a look-alike, and a JSON text in which something would have to change is no longer JSON.
 *
 * @param {string} pText - The text.
 * @param {boolean} [pIsName] - Whether it is the name of a field.
 * @return {string}
 */
export function linkedText(pText: string, pIsName?: boolean): string;
/**
 * A text from linkedText() as it was. Any other text stays as it is.
 *
 * @param {any} pText - The text.
 * @return {any}
 */
export function originalText(pText: any): any;
/**
 * The same for a request. pict evaluates the templates in a filter before it asks the server, so the { of a template goes out encoded. The
 * server reads it as the { it is.
 *
 * @param {any} pText - The text.
 * @return {any}
 */
export function requestText(pText: any): any;
/**
 * A template of the app's own that shows what a link can bring: a filter, or a chosen record. What its tags write into the quotes of an attribute
 * goes through attributeText(). The attribute has the same value as before, unless a quote has cut it off.
 *
 * This only sees an attribute whose element begins in the same template, with a name that is not from a tag. A {~NE:…~} stays: it writes a text of
 * the template, which can end the attribute.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pTemplate - The template.
 * @return {any}
 */
export function attributeTextTemplate(pPict: any, pTemplate: any): any;
/**
 * The name of the view that shows a filter. `FilterRenderType` lets a filter look like one of another type: a yes or no is a NumericMatch with
 * the view of a BooleanMatch. `CustomFilterViewHash` only counts when there is such a view.
 *
 * @param {any} pPict - The pict instance.
 * @param {Record<string, any>} pClause - The filter.
 * @return {string}
 */
export function filterViewHash(pPict: any, pClause: Record<string, any>): string;
/**
 * Turn on the filters of the address that a page is opened with, in the place of those that are on.
 *
 * @param {any} pPict - The pict instance.
 * @param {string} pExperience - The serialized filter experience as a string.
 * @param {string} pRecordSet - The record set it is for.
 * @return {Promise<void>}
 */
export function applyFilterExperience(pPict: any, pExperience: string, pRecordSet: string): Promise<void>;
/**
 * Every text in a value, with the names of its fields.
 *
 * @param {any} pValue - The value.
 * @param {string} [pKind] - 'text' for the texts alone, 'name' for the names alone.
 * @return {Array<string>}
 */
export function textsOf(pValue: any, pKind?: string): Array<string>;
/**
 * Add the tags that give what another tag writes, made safe for an app with RecordSetEscapeText:
 *  - {~RecordText:D:Record.Title~} is {~D:Record.Title~} as recordText() gives it;
 *  - {~RecordScriptText:D:Record.IDBook~} is {~D:Record.IDBook~} as recordScriptText() gives it;
 *  - {~RecordScriptArgument:D:Record.IDBook~} is {~D:Record.IDBook~} as recordScriptArgument() gives it. A tag writes a number as
 *    text, so this one looks at the text.
 *
 * With an address in brackets, {~RecordText:[AppData.Title]~}, it is the template at that address, with the tag in front of its tags.
 *
 * The README describes the first one, and says what the other two do. Those are for the templates of this module that show a record, which have
 * them with the option on. While it is off, a tag of the app's own that has one of those two names stays.
 *
 * Four more are for what comes with a link, in every app: {~PRSP-Text:…~} gives it as linkText() does, {~PRSP-Attribute:…~} as attributeText()
 * does, {~PRSP-ScriptArgument:…~} as an argument in a script, and {~PRSP-Comment:…~} is for JSON in a comment, which a > could end. In JSON,
 * \u003e is the same. With an address in brackets, these four give all of what the template there writes that way.
 *
 * @param {any} pPict - The pict instance.
 * @param {boolean} [pOnlyMissing] - Leave every tag alone that is there already. It can be the app's own.
 * @return {void}
 */
export function addRecordTextTags(pPict: any, pOnlyMissing?: boolean): void;
/**
 * The error a write ends in, or null when it was done.
 *
 * Without a readable answer there is an error already. A refusal is an answer like any other, though, to the RestClient and in
 * part to pict's entity provider. With RecordSetRejectRefusedWrites, one of these counts as a refusal:
 *  - a status above 299, which is how meadow-endpoints refuses;
 *  - an `Error` in an answer that has no ID of the record, which is how it refuses with `SendErrorStatusCodes: false`.
 *
 * @param {any} pPict - The pict instance.
 * @param {Record<string, any>|string} pRecordSet - The configuration or the name of the record set the write is for.
 * @param {() => string} fGetIDField - Gives the name of the ID of what was written. Asked only when that matters.
 * @param {any} pError - The error, if there was one.
 * @param {any} pResponse - The HTTP response, if there was one and it is known.
 * @param {any} pBody - The answer, parsed.
 * @return {any} For a refusal, an Error with the API's reason as its message and the HTTP status in StatusCode.
 */
export function getWriteFailure(pPict: any, pRecordSet: Record<string, any> | string, fGetIDField: () => string, pError: any, pResponse: any, pBody: any): any;
//# sourceMappingURL=RecordSet-Options.d.ts.map