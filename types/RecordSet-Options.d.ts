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