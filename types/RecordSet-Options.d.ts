/**
 * The options that change what this module does. Each is off until an app asks for it, so an app that takes a new version
 * and asks for nothing works as it did before. The README lists them under "Options".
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
 * The templates of a view. In an app with RecordSetEscapeText, some pieces of them have others in their place.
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
 * @return {any}
 */
export function mapTexts(pValue: any, fChange: (pText: string) => any): any;
/**
 * A text from outside the app that ends up in places of every kind, such as the label or the hash of a filter in a link: without the
 * characters that mean something in markup, in a script or in a template.
 *
 * @param {any} pValue - The value, which can be an object or an array with such texts.
 * @return {any}
 */
export function plainText(pValue: any): any;
/**
 * Add the tags that give what another tag writes, made safe for an app with RecordSetEscapeText:
 *  - {~RecordText:D:Record.Title~} is {~D:Record.Title~} as recordText() gives it;
 *  - {~RecordScriptText:D:Record.IDBook~} is {~D:Record.IDBook~} as recordScriptText() gives it;
 *  - {~RecordScriptArgument:D:Record.IDBook~} is {~D:Record.IDBook~} as recordScriptArgument() gives it. A tag writes a number as
 *    text, so this one looks at the text.
 *
 * With an address in brackets, {~RecordText:[AppData.Title]~}, it is the template at that address, with the tag in front of its tags.
 *
 * The README describes the first one, and says what the other two do. Those are for the templates of this module, which have them with the
 * option on. While it is off, a tag of the app's own that has one of those two names stays.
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