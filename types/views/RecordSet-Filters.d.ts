export = ViewRecordSetSUBSETFilters;
declare class ViewRecordSetSUBSETFilters extends libPictView {
    constructor(pFable: any, pOptions: any, pServiceHash: any);
    /** @type {import('fable') & import('pict') & { PictSectionRecordSet: import('../Pict-Section-RecordSet.js') }} */
    pict: any & import("pict") & {
        PictSectionRecordSet: {
            new (pFable: any, pOptions: any, pServiceHash: any): import("../services/RecordsSet-MetaController.js");
            default_configuration: Record<string, any>;
            isFableService: boolean;
            CoreServiceProviderBase: typeof import("fable-serviceproviderbase");
            PictRecordSetApplication: typeof import("../application/Pict-Application-RecordSet.js");
            RecordSetProviderBase: typeof import("../providers/RecordSet-RecordProvider-Base.js");
            RecordSetProviderMeadowEndpoints: typeof import("../providers/RecordSet-RecordProvider-MeadowEndpoints.js");
            ColumnDataProvider: typeof import("../providers/Column-Data-Provider.js");
            AssociationManager: typeof import("../providers/RecordSet-AssociationManager.js");
            DependentManager: typeof import("../providers/RecordSet-DependentManager.js");
            CardManager: typeof import("../providers/RecordSet-CardManager.js");
            AssociationEditorView: typeof import("./associate/RecordSet-AssociationEditor.js");
            AssociateBulkView: typeof import("./associate/RecordSet-AssociateBulk.js");
            AssociateMatrixView: typeof import("./associate/RecordSet-AssociateMatrix.js");
            AssociateUnlinkView: typeof import("./associate/RecordSet-AssociateUnlink.js");
            BulkDeleteView: typeof import("./delete/RecordSet-BulkDelete.js");
        };
    };
    chars: string;
    lookup: any[] | Uint8Array<ArrayBuffer>;
    newFilterSearchApplied: boolean;
    addFilterCallback: Function;
    removeFilterCallback: Function;
    _drawerOpen: boolean;
    _searchString: {};
    _renderEpoch: number;
    _addFilterOpen: boolean;
    _addFilterRecordSet: string;
    _addFilterViewContext: string;
    _addFilterSearch: string;
    _addFilterExpandedKey: any;
    filterFieldBlacklist: any[];
    /** @type {Map<string, Array<Set<string>>>} */
    _ownExperiences: Map<string, Array<Set<string>>>;
    _experienceCount: number;
    /** @type {Map<string, number>} */
    _lastExperiences: Map<string, number>;
    _loadedProviders: WeakSet<object>;
    /**
     * Bump the render epoch. Call this whenever the active filter clauses are
     * about to change in a way that would invalidate in-flight filter renders.
     *
     * @return {number} The new epoch value.
     */
    bumpRenderEpoch(): number;
    /**
     * Sets a callback function to be executed after a filter is added.
     * @param {function} pCallback - The callback function to be executed after a filter is added.
     */
    setAddFilterCallback(pCallback: Function): void;
    /**
     * Sets a callback function to be executed after a filter is removed.
     * @param {function} pCallback - The callback function to be executed after a filter is removed.
     */
    setRemoveFilterCallback(pCallback: Function): void;
    /**
     * Removes the callback function for adding a filter.
     */
    removeAddFilterCallback(): void;
    /**
     * Removes the callback function for removing a filter.
     */
    removeRemoveFilterCallback(): void;
    /**
     * @return {string} - The marshalling prefix configured for filters. Usually 'Bundle.'
     */
    getInformaryAddressPrefix(): string;
    /**
     * @param {string} pAddress - The address of the informary to get the value from.
     *
     * @return {any} - The value at the given address, using the informary marshalling prefix.
     */
    getInformaryScopedValue(pAddress: string): any;
    /**
     * Marshals data from the view to the model, usually AppData (or configured data store).
     * @returns {any} The result of the superclass's onMarshalFromView method.
     */
    onMarshalFromView(): any;
    /**
     * Marshals the data to the view from the model, usually AppData (or configured data store).
     * @returns {any} The result of the super.onMarshalToView() method.
     */
    onMarshalToView(): any;
    /** Toggle the slide-out filter drawer beneath the search bar. */
    toggleFilterDrawer(): boolean;
    /**
     * The current search term, read back from the active route URL (the source of truth) so
     * the search box stays populated across re-renders and reflects bookmarked/filtered URLs.
     * performSearch builds `.../FilteredTo/FBVOR~<field>~LK~<encoded %term%>~...` from the
     * SearchFields, so the term is the first LK value in the FilteredTo segment.
     *
     * @return {string}
     */
    _searchTermFromURL(): string;
    /** The number of active (structured) filter clauses for a record set. */
    getActiveFilterCount(pRecordSet: any): number;
    /**
     * Repaint the filter-bar chrome after a (re)render: the filters icon (outline vs filled
     * + count badge), the active-filter highlight, the persisted drawer-open state, and the
     * search input value (so applying a search no longer clears the search box).
     *
     * @param {string} pRecordSet
     */
    _paintFilterControls(pRecordSet: string): void;
    /**
     * Paint the Quick Filters bar into #PRSP_QuickFilters from the record set's quick-filter definitions
     * (host config or clever defaults), each control seeded with its clause's current value. Phase 1
     * renders the text controls; date/entity controls follow. Empty → the bar's :empty CSS hides it.
     *
     * @param {string} pRecordSet @param {string} pViewContext
     */
    _renderQuickFilters(pRecordSet: string, pViewContext: string): void;
    /**
     * Mount (idempotently) a pict-section-picker into a quick-filter entity host, configured from the
     * field's entity clause descriptor (RemoteTable / search columns / value column), single-select.
     * On change it upserts the clause + applies. Re-runs after each render (the bar repaints wholesale),
     * mirroring the form adapter's re-mount pattern. No-op if the picker module isn't registered.
     *
     * @param {string} pRecordSet @param {string} pViewContext @param {Record<string, any>} pMount
     */
    _mountQuickFilterEntity(pRecordSet: string, pViewContext: string, pMount: Record<string, any>): void;
    /**
     * Create any filter clauses a record set DEFAULTS to, before its first fetch runs.
     *
     * `DefaultRelativeDays` seeds a trailing date window, but the seed only ever ran as a
     * side effect of `getQuickFilterDefinitions`, and the only thing that calls that is this
     * view's own `onAfterRender` -- which happens AFTER the records have already come back.
     * So the date landed in the input box while the grid showed everything, and the customer's
     * "default to the last year" quietly meant "last year, once you press Apply". There is no
     * staged-vs-applied split to respect here: the seed writes into the same
     * `_ActiveFilterState[...].FilterClauses` array the fetch reads, so the fix is purely a
     * matter of running it earlier.
     *
     * Seeding is safe to force: `_seedRelativeDateDefaults` is once-per-field, refuses to
     * write over a bound that already has a value, and can only ever create a clause for a
     * field that configured `DefaultRelativeDays`. Call this AFTER any URL / filter-experience
     * hydration so a shared link still wins.
     *
     * The schema must resolve first -- `DefaultRelativeDays` is read off the filter schema,
     * which is only built once the entity schema returns.
     *
     * @param {string} pRecordSet - The record set whose defaults should be seeded.
     * @return {Promise<void>}
     */
    seedDefaultFilterClauses(pRecordSet: string): Promise<void>;
    /**
     * The distinct-value filter a clause should actually fetch with: its static `DistinctFilter`
     * narrowed by the CURRENT selection of every field named in `CascadeFrom`.
     *
     * This is what makes one quick filter depend on another — pick a Site and the Product list
     * collapses to the products that Site actually has. A parent with nothing picked narrows
     * nothing, so the child lists everything, which is the right zero state for a filter.
     *
     * `CascadeFrom` names FIELDS, and every filter definition's key equals its `FilterByColumn`,
     * so a field name is also the column to constrain. The returned string feeds both the fetch
     * and the provider's distinct cache key, so each distinct parent selection caches separately
     * and switching back to a previous Site is instant.
     *
     * @param {Record<string, any>} pProvider - The recordset provider (`RSP-Provider-<RecordSet>`).
     * @param {Record<string, any>} pDescriptor - The clause descriptor.
     * @return {string} The FoxHound filter stanza chain, or '' for no filter.
     */
    resolveCascadedDistinctFilter(pProvider: Record<string, any>, pDescriptor: Record<string, any>): string;
    /**
     * The quick-filter fields that declare `CascadeFrom` containing `pParentField`.
     *
     * @param {Record<string, any>} pProvider @param {string} pParentField
     * @return {Array<Record<string, any>>} Quick-filter definitions that depend on the parent.
     */
    resolveCascadeChildren(pProvider: Record<string, any>, pParentField: string): Array<Record<string, any>>;
    /**
     * After a parent selection changes, DROP each dependent child's staged selection and re-mount
     * its picker against the newly narrowed option list.
     *
     * The selection is dropped rather than kept because a child value that the new parent does not
     * have would otherwise stay staged and commit an unsatisfiable filter — the user picks a
     * different Site and the grid comes back empty with no visible reason why.
     *
     * @param {string} pRecordSet @param {string} pViewContext @param {string} pParentField
     */
    refreshCascadeChildren(pRecordSet: string, pViewContext: string, pParentField: string): void;
    /**
     * Mount (idempotently) a multi-select pict-section-picker into a quick-filter distinct host,
     * its options the clause's static `Options` or the column's distinct values (fetched + cached
     * on the recordset provider; re-mounted once the fetch resolves so the options fill in). The
     * picker substring-filters static options client-side, so search works without a server trip.
     * On change it STAGES the clause (Values array) — Apply / Search commits. No-op if the picker
     * module isn't registered.
     *
     * @param {string} pRecordSet @param {string} pViewContext @param {Record<string, any>} pMount
     */
    _mountQuickFilterDistinct(pRecordSet: string, pViewContext: string, pMount: Record<string, any>): void;
    /**
     * Apply a text quick filter: upsert (or clear) its tagged clause, then run the standard search +
     * serialize path. Commits on blur / Enter (not per-keystroke) so the re-render never steals focus.
     *
     * @param {string} pRecordSet @param {string} pViewContext @param {string} pField @param {string} pClauseKey @param {string} pValue
     */
    /**
     * Flip the show-deleted switch (the drawer-footer checkbox, RecordSetListShowDeletedFilter
     * recordsets). The switch is a REAL clause — a RawFilter referencing the Deleted column, which
     * suppresses the automatic `Deleted = 0` so soft-deleted rows enumerate — upserted into the
     * active filter state and applied through the normal search flow. Because the clause changes
     * the serialized filter experience, the route URL always changes: the fetch reliably fires,
     * and the state survives reloads and shared links. Clear/Reset drop it like any clause.
     *
     * @param {string} pRecordSet - The record set the toggle belongs to
     * @param {string} pViewContext - The view context (List, Dashboard)
     * @param {boolean} pChecked - Whether deleted records should be included
     */
    toggleShowDeletedFilter(pRecordSet: string, pViewContext: string, pChecked: boolean): void;
    /**
     * Paint the show-deleted checkbox into its drawer-footer host (next to Clear/Reset/Apply),
     * seeded from the clause's presence. Painted post-render like the quick bar; empty when the
     * record set hasn't opted in via RecordSetListShowDeletedFilter.
     *
     * @param {string} pRecordSet @param {string} pViewContext
     */
    _renderShowDeletedControl(pRecordSet: string, pViewContext: string): void;
    applyQuickFilterText(pRecordSet: any, pViewContext: any, pField: any, pClauseKey: any, pValue: any): void;
    /**
     * Stage one bound (`start`/`end`) of a field's DateRange quick-filter clause.
     * Doesn't fire the search — that waits for the user to click Apply / Search,
     * so the From and To inputs change once each without racing the fetch.
     *
     * @param {string} pRecordSet @param {string} pViewContext @param {string} pField @param {string} pClauseKey @param {'start'|'end'} pWhich @param {string} pValue
     */
    applyQuickFilterDate(pRecordSet: string, pViewContext: string, pField: string, pClauseKey: string, pWhich: "start" | "end", pValue: string): void;
    /**
     * Stage a field's entity quick-filter selection. Doesn't fire the search —
     * commit happens on Apply / Search.
     *
     * @param {string} pRecordSet @param {string} pViewContext @param {string} pField @param {string} pClauseKey @param {any} pValue
     */
    applyQuickFilterEntity(pRecordSet: string, pViewContext: string, pField: string, pClauseKey: string, pValue: any): void;
    /**
     * Stage a field's distinct quick-filter selection (the Values array of its
     * DistinctSelectedValueList clause). Doesn't fire the search — commit happens
     * on Apply / Search.
     *
     * @param {string} pRecordSet @param {string} pViewContext @param {string} pField @param {string} pClauseKey @param {Array<any>} pValues
     */
    applyQuickFilterDistinct(pRecordSet: string, pViewContext: string, pField: string, pClauseKey: string, pValues: Array<any>): void;
    /**
     * @param {Event} pEvent - The DOM event that triggered the search
     * @param {string} pRecordSet - The record set being filtered
     * @param {string} pViewContext - The view context for the filter (ex. List, Dashboard)
     */
    handleSearch(pEvent: Event, pRecordSet: string, pViewContext: string): void;
    /**
     * @param {string} pRecordSet - The record set being filtered
     * @param {string} pViewContext - The view context for the filter (ex. List, Dashboard)
     * @param {string} [pFilterString] - The filter string to apply, defaults to a single space if not provided
     */
    performSearch(pRecordSet: string, pViewContext: string, pFilterString?: string): void;
    /**
     * Clear all filter clauses for the given record set and view context.
     * @param {Event} pEvent - The DOM event that triggered the search
     * @param {string} pRecordSet - The record set being filtered
     * @param {string} pViewContext - The view context for the filter (ex. List, Dashboard)
     */
    handleClear(pEvent: Event, pRecordSet: string, pViewContext: string): void;
    /**
     * Reset the filters to default state or fallback to to clear everything if no default exist for the given record set and view context.
     * @param {Event} pEvent - The DOM event that triggered the search
     * @param {string} pRecordSet - The record set being filtered
     * @param {string} pViewContext - The view context for the filter (ex. List, Dashboard)
     */
    handleReset(pEvent: Event, pRecordSet: string, pViewContext: string): void;
    /**
     * @param {Event} pEvent - The DOM event that triggered the search
     * @param {string} pRecordSet - The record set being filtered
     * @param {string} pViewContext - The view context for the filter (ex. List, Dashboard)
     * @returns {boolean} - Always returns false to prevent default action
    */
    handleManage(pEvent: Event, pRecordSet: string, pViewContext: string): boolean;
    /**
     * @param {Event} pEvent - The DOM event that triggered the search
     * @param {string} pRecordSet - The record set being filtered
     * @param {string} pViewContext - The view context for the filter (ex. List, Dashboard)
     */
    toggleAddFilterPopover(pEvent: Event, pRecordSet: string, pViewContext: string): void;
    /** Close the add-filter popover. */
    closeAddFilterPopover(): void;
    /**
     * Filter the add-filter field list by a search term, re-rendering only the list so the
     * search input keeps focus.
     * @param {string} pValue - The search term.
     */
    searchAddFilter(pValue: string): void;
    /**
     * Expand or collapse a field's available clauses in the add-filter popover.
     * @param {string} pFilterKey - The field whose clauses to toggle.
     */
    toggleAddFilterField(pFilterKey: string): void;
    /**
     * (Re)build the add-filter popover's field list into AppData from the record set's filter
     * schema, honouring the current search term and the expanded field.
     * @param {string} pRecordSet - The record set whose filter schema to read.
     */
    _buildAddFilterFields(pRecordSet: string): void;
    /** Reflect the add-filter popover's open/closed state on its container element. */
    _paintAddFilterOpenState(): void;
    /**
     * Move the add-filter popover to <body>, so no ancestor overflow:hidden can clip it, carrying the
     * resolved theme tokens with it. Same approach as pict-section-picker's _portalPop.
     *
     * @param {HTMLElement} pPopover - the #PRSP_AddFilter_Popover element.
     */
    _portalAddFilterPopover(pPopover: HTMLElement): void;
    /**
     * Return a closed popover to its slot beside the trigger and drop everything the portal wrote. If a
     * re-render already put a fresh popover in the slot, the portaled one is stale and is removed.
     *
     * @param {HTMLElement} pPopover - the #PRSP_AddFilter_Popover element.
     */
    _restoreAddFilterPopover(pPopover: HTMLElement): void;
    /**
     * Remove any add-filter popover left on <body> by an earlier open, except the one to keep.
     *
     * @param {HTMLElement|null} pKeep - the popover to keep, or null to remove them all.
     */
    _sweepPortaledAddFilterPopover(pKeep: HTMLElement | null): void;
    /**
     * Place the portaled add-filter popover against its trigger in document coordinates (viewport rect
     * plus scroll), flipping above when there's more room there. Being absolute on <body>, it then moves
     * with the page like its trigger, so one placement per open is enough.
     *
     * @param {HTMLElement} pPopover - the #PRSP_AddFilter_Popover element (already display:block).
     */
    _positionAddFilterPopover(pPopover: HTMLElement): void;
    /**
     * @param {Event} pEvent - The DOM event that triggered the search
     * @param {string} pRecordSet - The record set being filtered
     * @param {string} pViewContext - The view context for the filter (ex. List, Dashboard)
     * @param {string} pFilterKey - The key of the filter to add
     * @param {string} pClauseKey - The key of the clause to add
     */
    addFilter(pEvent: Event, pRecordSet: string, pViewContext: string, pFilterKey: string, pClauseKey: string): void;
    /**
     * @param {Event} pEvent - The DOM event that triggered the search
     * @param {string} pRecordSet - The record set being filtered
     * @param {string} pViewContext - The view context for the filter (ex. List, Dashboard)
     * @param {string} pSpecificFilterKey - The key of the specific filter to remove
     */
    removeFilter(pEvent: Event, pRecordSet: string, pViewContext: string, pSpecificFilterKey: string): void;
    /**
     * Gets the filter schema for the given record set.
     * @param {string} pRecordSet - The record set to get the filter schema for
     * @return {Array<any>} - The filter schema for the given record set
     */
    getFilterSchema(pRecordSet: string): Array<any>;
    /**
     * Encodes the filter experience to a string.
     *
     * The page remembers what it has encoded, the last 200 of them. So filters that it finds in its address again, after a search, with the
     * Back button or for a saved filter, are not from a link. What a filter looks for goes into the address as it was in the link, and the page
     * remembers such a text, which has to get its look-alikes again.
     *
     * @param {Record<string, any>} pExperience - The filter experience to serialize.
     * @return {Promise<string>} - The serialized filter experience as a string.
     */
    serializeFilterExperience(pExperience: Record<string, any>): Promise<string>;
    /**
     * Decodes the filter experience from a string.
     *
     * The filters of a link are checked, see _checkLinkedFilters().
     *
     * @param {string} pExperience - The serialized filter experience as a string.
     * @param {string} [pRecordSet] - The record set it is for.
     * @return {Promise<Record<string, any>>} - The filters.
     */
    deserializeFilterExperience(pExperience: string, pRecordSet?: string): Promise<Record<string, any>>;
    /**
     * Turn on the filters of the address that a page is opened with, in the place of those that are on.
     *
     * They are checked first, which can take a while. When somebody has opened another address for the record set by then, the filters of that one
     * stay on.
     *
     * @param {string} pExperience - The serialized filter experience as a string.
     * @param {string} pRecordSet - The record set it is for.
     * @return {Promise<void>}
     */
    applyFilterExperience(pExperience: string, pRecordSet: string): Promise<void>;
    /**
     * The filters in an address. Anybody can make a link, and a filter in it is more than what to look for: it brings its label, the template
     * that shows a chosen record, the input for its value.
     *
     * Everything that the app has in a filter of its own stays as the link has it. A template, an input or an address that the app does not
     * have is not taken from a link: the filter gets the one that it has in the app now. Any other setting loses the characters that could be
     * markup, a script or a template. In a label they become others that look like them.
     *
     * What to look for can be any text. Where it could be more than a text, it gets look-alikes, see linkedText().
     *
     * @param {any} pClauses - The filters.
     * @param {string} [pRecordSet] - The record set they are for.
     * @param {Array<Set<string>>} [pLinkedTexts] - For an address that this page has made: the texts from a link that each of its filters looks for.
     * @return {Promise<Array<Record<string, any>>>}
     */
    _checkLinkedFilters(pClauses: any, pRecordSet?: string, pLinkedTexts?: Array<Set<string>>): Promise<Array<Record<string, any>>>;
    /**
     * Load the schema of a record set. Most of the app's filters are made from it.
     *
     * @param {string} pRecordSet - The record set.
     * @return {Promise<void>}
     */
    _loadFilterSchema(pRecordSet: string): Promise<void>;
    /**
     * Check the filters of a link against those that the app has now.
     *
     * @param {Array<Record<string, any>>} pClauses - The filters of the link.
     * @param {string} pRecordSet - The record set they are for.
     * @param {Array<Set<string>>} [pLinkedTexts] - For filters of this page: the texts from a link that each of them looks for.
     * @return {{ Clauses: Array<Record<string, any>>, NeedsSchema: boolean }} The filters to use, and whether that could be different once the
     *     schema of the record set is there.
     */
    _checkFilters(pClauses: Array<Record<string, any>>, pRecordSet: string, pLinkedTexts?: Array<Set<string>>): {
        Clauses: Array<Record<string, any>>;
        NeedsSchema: boolean;
    };
    /**
     * The PictForm of a filter in a link. The notes of pict-section-form in it say where the input writes, so they stay only when that is in this
     * filter. Without them, pict-section-form makes them again.
     *
     * @param {any} pForm - The PictForm.
     * @param {string} pPlace - The address of the filter, with the . after it.
     * @return {any} The same, or a copy without the notes.
     */
    _checkFormNotes(pForm: any, pPlace: string): any;
    /**
     * What the app has in its filters for a record set: in those it is configured with, and in those that are on. Its code can have made one of
     * these, or somebody has added it here. When it came with an earlier link, it was checked then.
     *
     * @param {string} pRecordSet - The record set.
     * @return {{ Clauses: Array<Record<string, any>>, Settings: Set<string>, Values: Set<string>, getAllClauses: () => Array<Record<string, any>> }}
     *     The configured filters, each setting of all filters, and each text in what they look for. A text counts only as what it is there, a text or
     *     the name of a field. One of a filter that is on counts only for the same setting of a filter that looks for the same, too: it can be from an
     *     earlier link, and is no date then. The last one gives the configured filters of all record sets. Those that are made from a schema are
     *     missing where it is not there yet.
     */
    _getOwnFilterSettings(pRecordSet: string): {
        Clauses: Array<Record<string, any>>;
        Settings: Set<string>;
        Values: Set<string>;
        getAllClauses: () => Array<Record<string, any>>;
    };
    /**
     * A setting of a filter in a link that no filter of the app's has like that: what it becomes.
     *
     * @param {Record<string, any>} pClause - The filter.
     * @param {string} pKey - The setting.
     * @param {string} pRecordSet - The record set of the page.
     * @param {Array<Record<string, any>>} pConfiguredClauses - The filters that the app is configured with.
     * @return {any} The value. Undefined when the filter is to be without that setting.
     */
    _checkSetting(pClause: Record<string, any>, pKey: string, pRecordSet: string, pConfiguredClauses: Array<Record<string, any>>): any;
    /**
     * Whether a filter looks for a date, a number or a yes or no. One with a view of the app's own does when all filters of the app's with that
     * view do.
     *
     * @param {Record<string, any>} pClause - The filter.
     * @param {{ Clauses: Array<Record<string, any>>, getAllClauses: () => Array<Record<string, any>> }} pOwn - The filters that the app is
     *     configured with for this record set, and for all of them.
     * @return {boolean|undefined} Undefined for a view that no filter of the app's has. The app can make one from the schema.
     */
    _isNumberFilter(pClause: Record<string, any>, pOwn: {
        Clauses: Array<Record<string, any>>;
        getAllClauses: () => Array<Record<string, any>>;
    }): boolean | undefined;
    /**
     * @param {string} string - The string to compress.
     * @param {CompressionFormat} [encoding='gzip'] - The encoding to use for compression, defaults to 'gzip'.
     * @return {Promise<ArrayBuffer>} - The compressed byte array.
     */
    compress(string: string, encoding?: CompressionFormat): Promise<ArrayBuffer>;
    /**
     * @param {Uint8Array} byteArray - The byte array to decompress.
     * @param {CompressionFormat} [encoding='gzip'] - The encoding to use for compression, defaults to 'gzip'.
     */
    decompress(byteArray: Uint8Array, encoding?: CompressionFormat): Promise<string>;
    /**
     * @param {ArrayBuffer} arraybuffer - The ArrayBuffer to encode to Base64.
     * @return {string} - The Base64 encoded string.
     */
    encode(arraybuffer: ArrayBuffer): string;
    /**
     * @param {string} base64 - The Base64 encoded string to decode to an ArrayBuffer.
     * @return {ArrayBuffer} - The decoded ArrayBuffer.
     */
    decode(base64: string): ArrayBuffer;
}
declare namespace ViewRecordSetSUBSETFilters {
    export { FilterIconOutline, FilterIconFilled, _DEFAULT_CONFIGURATION_SUBSET_Filter as default_configuration };
}
import libPictView = require("pict-view");
declare var FilterIconOutline: string;
declare var FilterIconFilled: string;
/** @type {Record<string, any>} */
declare const _DEFAULT_CONFIGURATION_SUBSET_Filter: Record<string, any>;
//# sourceMappingURL=RecordSet-Filters.d.ts.map