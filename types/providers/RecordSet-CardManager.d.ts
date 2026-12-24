export = RecordSetCardManager;
/**
 * RecordSetCardManager — a global registry of "record preview cards". A card is a small, meaningful
 * view of one record plus links to its most important actions, defined entirely in CONFIGURATION per
 * recordset (no code). Any list, record view, or dashboard can drop a trigger (`{~RecordCard:~}` tag or
 * `triggerHTML()`); clicking it fetches the record (cached EntityProvider) and shows an anchored popover
 * card next to the trigger.
 *
 * Config shape (registered via settings.RecordCards or registerCard()):
 *   {
 *     Entity: 'Author',                              // Meadow entity to fetch (default: the recordset name)
 *     Title: 'Name',                                 // a field name OR a '{~...~}' template
 *     Subtitle: '{~RecordText:D:Record.City~}, {~RecordText:D:Record.Country~}',
 *     Image: 'PhotoURL',                             // optional image field/template
 *     Fields: [ { Label: 'Books', Value: 'BookCount' }, ... ],   // labeled values (field OR template)
 *     Template: '<custom markup with {~RecordText:D:Record.X~}>', // alternative to Fields (full control)
 *     Actions: [ { Label:'View', Icon:'Eye', Route:'#/PSRS/Author/View/{~D:Record.GUIDAuthor~}' },
 *                { Label:'Download', Icon:'Download', URL:'FileURL' } ]   // Route | URL | Handler
 *   }
 *
 * A field name writes the field as text when the app has RecordSetEscapeText, and as HTML when it has not. A template is written as
 * it is: {~RecordText:D:…~} in it does as a field name does, and {~D:…~} always writes HTML. In an address (Image, Route, URL) and in
 * a Handler there is no HTML, so with the option every tag there writes text that cannot end the address or the script. A card that is
 * opened with { Rich: true } evaluates no tags in a Handler.
 */
declare class RecordSetCardManager extends libPictProvider {
    constructor(pFable: any, pOptions: any, pServiceHash: any);
    _cards: {};
    _popoverElementID: string;
    _dismissBound: boolean;
    _openForKey: any;
    /**
     * Register a card layout for a recordset. Pre-compiles the config into a pict template so render is a
     * single parseTemplateByHash against the fetched record.
     * @param {String} pRecordSetName
     * @param {Object} pCardConfig
     */
    registerCard(pRecordSetName: string, pCardConfig: any): void;
    hasCard(pRecordSetName: any): boolean;
    /**
     * A config value is a field name unless it already contains a template expression.
     * @param {any} pValue
     * @param {string} [pTag] - The tag that writes the field.
     * @return {string}
     */
    _valueTemplate(pValue: any, pTag?: string): string;
    /** The template of an address. It goes into an attribute, so with RecordSetEscapeText every tag in it writes text. */
    _addressTemplate(pValue: any): any;
    /** Compile a card config into a pict template string (resolved against the record at render time). */
    _buildCardTemplate(pConfig: any): string;
    /**
     * The clickable inline trigger: a label + a small preview icon. Degrades to plain text when no card is
     * registered for the recordset.
     * @param {String} pRecordSetName
     * @param {String|Number} pID
     * @param {String} pLabel - HTML. The {~RecordCard:~} tag escapes a label that comes from a record when the app has
     *   RecordSetEscapeText; a caller of this method does that itself.
     * @return {String}
     */
    triggerHTML(pRecordSetName: string, pID: string | number, pLabel: string): string;
    /**
     * Open the preview card for a record next to an anchor element. The record is fetched through the
     * cached EntityProvider unless a full record object is passed.
     * @param {String} pRecordSetName
     * @param {String|Number|Object} pIDOrRecord
     * @param {HTMLElement} pAnchorElement
     */
    openCard(pRecordSetName: string, pIDOrRecord: string | number | any, pAnchorElement: HTMLElement, pOptions: any): void;
    /** Fetch the full record (and, when the audit stripe is on, its creating/updating user names) then show. */
    _fetchAndShow(pCard: any, pID: any, pAnchorElement: any, pKey: any, pOptions: any, pFallbackRecord: any): void;
    /**
     * Resolve + cache the set of BOOLEAN columns for an entity (so rich cards show 0/1 bits as checkboxes).
     * Uses the host-supplied `SchemaSource(entity, cb) -> (err, schema)` — meadow JSON-schema (`properties[].type`)
     * or Stricture (`Columns[].DataType`). No source / fetch failure → no booleans (values render verbatim).
     */
    _ensureSchema(pEntity: any, fComplete: any): any;
    _schemaBooleans: {};
    /** Synthesize a card for an entity that has none registered, so every record still gets a preview. */
    _defaultCard(pRecordSetName: any, pOptions: any): {
        Entity: any;
        IDField: any;
        GUIDField: any;
        TemplateHash: any;
        Config: {
            _Default: boolean;
            Title: any;
            Actions: any[];
        };
    };
    /** Resolve creating/updating user display names onto the record (cached lookups) before a sync render. */
    _resolveAuditUsers(pRecord: any, fComplete: any): any;
    _renderAndShow(pCard: any, pRecord: any, pAnchorElement: any, pKey: any, pOptions: any): void;
    _lastShow: {
        Card: any;
        Record: any;
        Anchor: any;
        Key: any;
        Options: any;
    };
    /** Take the address off an action when a record made it a script. An address that the app wrote as a script stays. */
    _dropScriptAddresses(pPopover: any, pConfig: any): void;
    /** Build the dynamic card HTML: head + all meaningful columns + (when on) the audit stripe + actions. */
    _buildRichCardHTML(pCard: any, pRecord: any, pOptions: any): string;
    /** Every real data column (skipping id/guid — surfaced via copy buttons — audit, nulls + objects). */
    _richFields(pRecord: any, pSkipField: any, pBooleanFields: any): any[];
    /** A checkbox glyph for a schema-boolean value — filled when on, an empty box when off. */
    _boolHTML(pOn: any): string;
    /** The thin audit stripe: Created/Updated date + user, plus ID/GUID copy buttons (value shown on hover). */
    _auditStripeHTML(pCard: any, pRecord: any): string;
    _copyButtonHTML(pLabel: any, pValue: any, pIcon: any): string;
    /** The card's configured actions (View, …) + the global Audit toggle pushed to the right. */
    _richActionsHTML(pConfig: any, pRecord: any, pOptions: any): string;
    /** Build one action anchor/button, resolving its Route/URL template + icon against the record. */
    _actionHTML(pAction: any, pRecord: any): string;
    /** Resolve a field-name-or-template config value against a record into a plain string. */
    _resolveText(pValue: any, pRecord: any): any;
    /** The address of an action the same way, for its attribute. */
    _resolveAddress(pValue: any, pRecord: any): string;
    _deriveTitle(pRecord: any, pCard: any): any;
    /** `MaterialCode` → `Material Code`, `mix_id` → `mix id`. */
    _humanizeLabel(pKey: any): string;
    /** Human-readable date — `Jun 21, 2026 05:47` (or `Jun 21, 2026` with no time) from an ISO string. */
    _fmtDate(pDate: any): string;
    _escapeHTML(pValue: any): string;
    _escapeAttribute(pValue: any): string;
    /** Whether the audit stripe is globally enabled (localStorage, with an in-memory fallback). */
    getAuditEnabled(): boolean;
    setAuditEnabled(pEnabled: any): void;
    _auditEnabled: boolean;
    /** Flip the global audit setting and repaint the open card so its stripe shows/hides immediately. */
    toggleAudit(): any;
    /** Copy a value (an ID / GUID) to the clipboard with a brief confirmation on the button. */
    copyValue(pValue: any, pButton: any): void;
    _ensurePopover(): HTMLElement;
    /** Anchor the popover under the trigger, flipping above / clamping horizontally near the viewport edge. */
    _position(pPopover: any, pAnchorElement: any): void;
    _isOpen(): boolean;
    closeCard(): void;
    /**
     * One-time document handlers that dismiss the card on an outside click or Escape. Browser-level events
     * with no inline-handler equivalent — bound once, guarded so they never stack.
     */
    _bindDismiss(): void;
}
declare namespace RecordSetCardManager {
    export { _DEFAULT_CONFIGURATION as default_configuration };
}
import libPictProvider = require("pict-provider");
declare namespace _DEFAULT_CONFIGURATION {
    let ProviderIdentifier: string;
    let AutoInitialize: boolean;
    let AutoInitializeOrdinal: number;
    let CSS: string;
    let CSSPriority: number;
}
//# sourceMappingURL=RecordSet-CardManager.d.ts.map