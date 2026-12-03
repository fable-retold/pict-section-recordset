export = viewRecordSetAssociateMatrix;
declare class viewRecordSetAssociateMatrix extends libPictView {
    constructor(pFable: any, pOptions: any, pServiceHash: any);
    /** @type {import('pict') & { PictSectionRecordSet: any }} */
    pict: import("pict") & {
        PictSectionRecordSet: any;
    };
    _associationHash: any;
    _side: {
        Left: Record<string, any>;
        Right: Record<string, any>;
    };
    _searchTimers: {
        Left: any;
        Right: any;
    };
    /** @param {'Left'|'Right'} pColumn @return {Record<string, any>} A blank per-side state. */
    _blankSide(pColumn: "Left" | "Right"): Record<string, any>;
    /** @return {any} The association manager provider. */
    get manager(): any;
    /** A DOM/address-safe key for this screen. */
    get safeKey(): string;
    addRoutes(pPictRouter: any): boolean;
    /**
     * Route handler — resolve the association + which side is on the left, then paint.
     * @param {Record<string, any>} pRoutePayload
     */
    handleMatrixRoute(pRoutePayload: Record<string, any>): Promise<boolean>;
    /**
     * Paint the screen shell, then fetch + render both tables.
     * @return {Promise<boolean>}
     */
    renderMatrix(): Promise<boolean>;
    /** @param {'Left'|'Right'} pColumn @return {Record<string, any>} The panel shell record. */
    _panelRecord(pColumn: "Left" | "Right"): Record<string, any>;
    /** The ColumnDataProvider persistence scope for a side (distinct from the List view's per-entity scope). */
    _columnScope(pColumn: any): string;
    /** @return {any} The column-visibility persistence provider (localStorage; host-overridable). */
    get columnProvider(): any;
    /**
     * Effective visibility for a column: a stored user override wins, else the developer default
     * (visible unless `DefaultHidden`).
     * @param {'Left'|'Right'} pColumn @param {Record<string, any>} pCol
     * @return {boolean}
     */
    _isColumnVisible(pColumn: "Left" | "Right", pCol: Record<string, any>): boolean;
    /** @param {'Left'|'Right'} pColumn @return {Array<Record<string, any>>} The currently-visible columns. */
    _visibleColumns(pColumn: "Left" | "Right"): Array<Record<string, any>>;
    /** @param {'Left'|'Right'} pColumn @return {string} */
    _sideLabel(pColumn: "Left" | "Right"): string;
    /**
     * Fetch page 0 for a side (fresh search / first load), store the records, and render its table.
     * @param {'Left'|'Right'} pColumn @return {Promise<void>}
     */
    _fetchSide(pColumn: "Left" | "Right"): Promise<void>;
    /**
     * Fetch + append the next page for a side ("Load more").
     * @param {'Left'|'Right'} pColumn @return {Promise<void>}
     */
    loadMoreSide(pColumn: "Left" | "Right"): Promise<void>;
    /**
     * Debounced search for a side — re-fetches page 0. Only the table container repaints, so the search
     * input keeps focus.
     * @param {'Left'|'Right'} pColumn @param {string} pTerm
     */
    searchSide(pColumn: "Left" | "Right", pTerm: string): void;
    /**
     * Build the row models for a side and render its table into the panel's table container.
     * @param {'Left'|'Right'} pColumn
     */
    _renderSideTable(pColumn: "Left" | "Right"): void;
    /**
     * Open/close a side's column chooser popover (the "Columns" button). Re-renders its rows on open.
     * @param {'Left'|'Right'} pColumn
     */
    toggleColumnChooser(pColumn: "Left" | "Right"): void;
    /** Close a side's column chooser (the backdrop's outside-click handler). @param {'Left'|'Right'} pColumn */
    closeColumnChooser(pColumn: "Left" | "Right"): void;
    /** Render a side's column-chooser rows (every declared column, checked when effectively visible). */
    _renderColumnChooser(pColumn: any): void;
    /**
     * Toggle one column's visibility — persisted through the ColumnDataProvider (localStorage; a host can
     * register its own provider for server-side prefs). Refuses to hide the last visible column.
     * @param {'Left'|'Right'} pColumn @param {string} pKey
     */
    toggleColumn(pColumn: "Left" | "Right", pKey: string): void;
    /** Clear a side's column overrides — back to the developer defaults. */
    resetColumns(pColumn: any): void;
    /**
     * Toggle a row's selection (the row click). Updates the selection set + the row's visual state + the
     * stats, without re-rendering the whole table (so scroll + focus are preserved).
     * @param {'Left'|'Right'} pColumn @param {string|number} pValue
     */
    toggleRow(pColumn: "Left" | "Right", pValue: string | number): void;
    /** @param {'Left'|'Right'} pColumn @return {number} */
    _selectedCount(pColumn: "Left" | "Right"): number;
    /** Recompute the live stats line + the link button's enabled state. */
    updateStats(): void;
    /**
     * Create the cross-product of joins for the checked rows — every left record linked to every right
     * record — skipping pairs that already exist (one INN lookup). Confirms first for large sets.
     * @return {Promise<void>}
     */
    associateMatrix(): Promise<void>;
    /** Crude singularizer for the subtitle copy ("Books" -> "Book"). */
    _singular(pLabel: any): any;
    /**
     * Non-blocking notification via the host modal's toast, when available.
     * @param {string} pMessage @param {string} pType
     */
    _toast(pMessage: string, pType: string): void;
}
declare namespace viewRecordSetAssociateMatrix {
    export { _DEFAULT_CONFIGURATION_AssociateMatrix as default_configuration };
}
import libPictView = require("pict-view");
/**
 * The Matrix Associate screen — a dual-TABLE bulk-link tool for one association. Unlike the chip-picker
 * screens, each side is a full record table with configurable columns (per-side `TableColumns`) and a
 * checkbox per row — built for connecting complex records (Materials ↔ Pay Items, with several codes
 * and data points on both sides) where a single label can't disambiguate. Multi-select rows on BOTH
 * sides; a live stats line shows the pending count; "Link selected" creates the CROSS-PRODUCT of joins
 * (every left record × every right record), skipping pairs that already exist.
 *
 * Registered ONCE by the metacontroller as `RSP-RecordSet-AssociateMatrix` and parameterized by route:
 *   /PSRS/AssociateMatrix/:Association                 (left = the association's SideA)
 *   /PSRS/AssociateMatrix/:Association/:LeftRecordSet  (left = the named side)
 *
 * Records + columns flow through the shared `RecordSetAssociationManager` (fetchSidePage + TableColumns).
 */
/** @type {Record<string, any>} */
declare const _DEFAULT_CONFIGURATION_AssociateMatrix: Record<string, any>;
//# sourceMappingURL=RecordSet-AssociateMatrix.d.ts.map