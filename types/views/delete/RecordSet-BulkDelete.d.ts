export = viewRecordSetBulkDelete;
declare class viewRecordSetBulkDelete extends libPictView {
    constructor(pFable: any, pOptions: any, pServiceHash: any);
    /** @type {import('pict') & { PictSectionRecordSet: any }} */
    pict: import("pict") & {
        PictSectionRecordSet: any;
    };
    _recordSet: any;
    _config: any;
    _presetRecordID: any;
    _records: any[];
    _recordsByID: {};
    _cursor: number;
    _hasMore: boolean;
    _filterString: string;
    _filterExperience: string;
    _selected: {};
    _mode: string;
    _replacement: {};
    /** @return {any} The registered recordset provider. */
    get provider(): any;
    /** @return {any} The column-visibility persistence provider (localStorage; host-overridable). */
    get columnProvider(): any;
    /** @return {number} */
    _pageSize(): number;
    /** @return {boolean} Whether advanced (reassign) delete is enabled for this recordset. */
    _advancedEnabled(): boolean;
    addRoutes(pPictRouter: any): boolean;
    /**
     * Route handler — parse the recordset + optional single record, then paint.
     * @param {Record<string, any>} pRoutePayload
     */
    handleBulkDeleteRoute(pRoutePayload: Record<string, any>): Promise<boolean>;
    /** A DOM/address-safe key for this screen. */
    get safeKey(): string;
    /** @return {string} A label for the records being deleted. */
    _recordLabel(): string;
    /** @return {Array<string>} The recordset's search fields (config, else the display field). */
    _searchFields(): Array<string>;
    /** @return {string} The best display field for a record (config override, else a common name column). */
    _displayField(): string;
    /** Column persistence scope for the bulk-delete table. */
    _columnScope(): string;
    /** @return {Array<Record<string, any>>} The table columns (RecordSetListColumns, else a single display column). */
    _columns(): Array<Record<string, any>>;
    /**
     * Fetch one page of the recordset's records (or the single preset record). The FilterString is encoded
     * the same way the List view encodes it before handing it to the provider.
     * @param {boolean} pReset
     * @return {Promise<void>}
     */
    _fetchPage(pReset: boolean): Promise<void>;
    /**
     * Paint the screen shell, load the first page, render the table (+ the reassign section in Advanced mode).
     * @return {Promise<boolean>}
     */
    renderScreen(): Promise<boolean>;
    /** Effective visibility for a column (stored override wins, else `!DefaultHidden`). */
    _isColumnVisible(pCol: any): boolean;
    /** @return {Array<Record<string, any>>} The currently-visible columns. */
    _visibleColumns(): Array<Record<string, any>>;
    /** Resolve a cell value for a column on a record (the synthetic __display column uses the name heuristic). */
    _cellValue(pRecord: any, pColumn: any): any;
    /** A human-friendly display name for a record (first present of the common name columns, else #id). */
    _displayName(pRecord: any): string;
    /** Build the row models for the loaded records and render the table. */
    _renderTable(): void;
    /** Load the next page of records and append it. @return {Promise<void>} */
    loadMore(): Promise<void>;
    /**
     * Toggle a record's selection (the row click). Re-renders the reassign section in Advanced mode so its
     * per-record replacement pickers track the selection.
     * @param {string|number} pRecordID
     */
    toggleRow(pRecordID: string | number): void;
    /** Select / clear all the LOADED rows (the header checkbox). */
    toggleSelectAll(): void;
    /** Switch Basic/Advanced mode (show/hide the reassign card + repaint the toggle). @param {string} pMode */
    setMode(pMode: string): void;
    /** Render the reassign section (a replacement picker per selected record) + mount the pickers. */
    _renderReassign(): void;
    /**
     * Mount a single-select replacement picker over the same recordset entity, culling every id selected
     * for deletion (so a record can't be its own or another victim's replacement).
     * @param {string|number} pRecordID @param {string} pHostID @param {Array<string>} pExcludeIDs
     */
    _mountReplacementPicker(pRecordID: string | number, pHostID: string, pExcludeIDs: Array<string>): void;
    /** @return {number} */
    _selectedCount(): number;
    /** Recompute the stats line + the Delete button's enabled state. */
    updateStats(): void;
    /**
     * Delete the selected records (confirm via the host modal). In Advanced mode, each record's
     * relationships are repointed to its chosen replacement first, and the record is deleted only when the
     * repoint has zero failures (there are no DB transactions, so a partial repoint must not orphan rows).
     * @return {Promise<void>}
     */
    confirmBulkDelete(): Promise<void>;
    /** Open/close the column chooser. */
    toggleColumnChooser(): void;
    /** Close the column chooser (backdrop outside-click). */
    closeColumnChooser(): void;
    /** Render the chooser rows. */
    _renderColumnChooser(): void;
    /** Toggle one column's visibility (persisted; refuses to hide the last visible column). @param {string} pKey */
    toggleColumn(pKey: string): void;
    /** Clear column overrides — back to developer defaults. */
    resetColumns(): void;
    /** Crude singularizer ("Books" -> "Book"). */
    _singular(pLabel: any): any;
    /** Non-blocking notification via the host modal's toast, when available. @param {any} pMessage @param {any} [pType] @param {Record<string, any>} [pOptions] - more of the toast's options */
    _toast(pMessage: any, pType?: any, pOptions?: Record<string, any>): void;
}
declare namespace viewRecordSetBulkDelete {
    export { _DEFAULT_CONFIGURATION_BulkDelete as default_configuration };
}
import libPictView = require("pict-view");
/**
 * The Bulk Delete screen — select a batch of a recordset's records and delete them together (to clean up
 * duplicates / bad imports). A searchable, paged record table with a checkbox per row + select-all; "Delete
 * selected" removes them all after a confirm.
 *
 * Two modes:
 *   - Basic: just delete the checked records.
 *   - Advanced (opt in per recordset via `RecordSetAdvancedDelete`): for each record being deleted, pick ONE
 *     replacement record (same recordset); all of that record's many-to-many joins and one-to-many
 *     dependents are REPOINTED to the replacement first (via the metacontroller's reassociation
 *     orchestrator), and the record is only deleted when its repoint succeeds cleanly. This is the "delete
 *     the misspelled Author, move his books to the correct one" workflow.
 *
 * Registered ONCE by the metacontroller as `RSP-RecordSet-BulkDelete` and parameterized by route:
 *   /PSRS/:RecordSet/BulkDelete                       (bulk selection)
 *   /PSRS/:RecordSet/BulkDelete/Record/:RecordID      (single record, Advanced — the Read view's advanced path)
 *
 * Data flows through the registered recordset provider (getRecords + deleteRecord) and the reassociation
 * orchestrator on `pict.PictSectionRecordSet`. The replacement picker comes from `pict-section-picker`
 * (soft dependency); confirm/toast come from `pict-section-modal`; column visibility persists through the
 * `ColumnDataProvider`.
 */
/** @type {Record<string, any>} */
declare const _DEFAULT_CONFIGURATION_BulkDelete: Record<string, any>;
//# sourceMappingURL=RecordSet-BulkDelete.d.ts.map