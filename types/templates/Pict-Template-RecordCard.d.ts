export = PictTemplateProviderRecordCard;
/**
 * The `{~RecordCard:RecordSet^IDAddress^Label~}` template tag — drops an inline preview-card trigger
 * (a label + a small icon) anywhere a record is referenced (lists, record views, dashboards). Clicking
 * it opens the recordset's configured preview card in an anchored popover (see RecordSet-CardManager).
 *
 * Three `^`-separated parts (the third is optional):
 *   1. RecordSet name (literal, e.g. `Author`).
 *   2. The record id — a literal number OR an address resolved against the current data (`Record.IDAuthor`).
 *   3. The visible label — an address (`Record.Name`) OR a literal string. Defaults to the id.
 *
 * Unlike `{~E:~}` this renders synchronously (no fetch): it only emits the trigger; the record is fetched
 * lazily on click. When no card is registered for the recordset it degrades to the plain label.
 */
declare class PictTemplateProviderRecordCard extends libPictTemplate {
    constructor(pFable: any, pOptions: any, pServiceHash: any);
    render(pTemplateHash: any, pRecord: any, pContextArray: any, pScope: any, pState: any): any;
    /** Async entry just defers to the synchronous render (no fetch happens here — it is click-driven). */
    renderAsync(pTemplateHash: any, pRecord: any, fCallback: any, pContextArray: any, pScope: any, pState: any): any;
}
import libPictTemplate = require("pict-template");
//# sourceMappingURL=Pict-Template-RecordCard.d.ts.map