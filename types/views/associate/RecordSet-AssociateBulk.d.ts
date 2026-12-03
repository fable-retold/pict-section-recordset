export = viewRecordSetAssociateBulk;
declare class viewRecordSetAssociateBulk extends libPictView {
    constructor(pFable: any, pOptions: any, pServiceHash: any);
    /** @type {import('pict') & { PictSectionRecordSet: any }} */
    pict: import("pict") & {
        PictSectionRecordSet: any;
    };
    _anchorRecordSet: any;
    _associationHash: any;
    _anchorID: any;
    _thisSide: any;
    _otherSide: any;
    _otherRecords: any[];
    _cursor: number;
    _hasMore: boolean;
    _search: string;
    _searchTimer: NodeJS.Timeout;
    _selected: {};
    _originalLinked: {};
    /** @return {any} The association manager provider. */
    get manager(): any;
    /** @return {any} The column-visibility persistence provider (localStorage; host-overridable). */
    get columnProvider(): any;
    /** @return {number} The other-side page size for the reconcile table. */
    _pageSize(): number;
    addRoutes(pPictRouter: any): boolean;
    /**
     * Route handler — parse the anchor recordset, association, and optional preset anchor id, then paint.
     * @param {Record<string, any>} pRoutePayload
     */
    handleAssociateRoute(pRoutePayload: Record<string, any>): Promise<boolean>;
    /** A DOM/address-safe key for this screen's pickers + table. */
    get safeKey(): string;
    /** @return {string} */
    _anchorLabel(): string;
    /** @return {string} */
    _otherLabel(): string;
    /** Persistence scope for this association's other-side column visibility (distinct from list/matrix). */
    _columnScope(): string;
    /**
     * Load the anchor's current links (seeding the checked state + link snapshot), fetch the first page of
     * the other side, paint the screen, and mount the anchor picker + reconcile table.
     * @return {Promise<boolean>}
     */
    renderScreen(): Promise<boolean>;
    /**
     * Fetch one page of the OTHER side's records (search + offset paging). Reuses fetchSidePage by passing
     * the OTHER side's RecordSet name so it resolves that side as "this side".
     * @param {boolean} pReset - reset the offset + replace the loaded records (vs append the next page).
     * @return {Promise<void>}
     */
    _fetchPage(pReset: boolean): Promise<void>;
    /**
     * Mount the anchor (this side) picker — single select, preselected to the current anchor.
     * @param {Record<string, any>} pSides @param {string} pHostID
     */
    _mountAnchorPicker(pSides: Record<string, any>, pHostID: string): void;
    /**
     * The anchor picker's OnChange — switch the anchor and repaint (loads its current links + first page).
     * @param {string|number} pAnchorID
     * @return {Promise<void>}
     */
    selectAnchor(pAnchorID: string | number): Promise<void>;
    /** Effective visibility for a column (stored override wins, else `!DefaultHidden`). */
    _isColumnVisible(pCol: any): boolean;
    /** @return {Array<Record<string, any>>} The currently-visible other-side columns. */
    _visibleColumns(): Array<Record<string, any>>;
    /** Build the row models for the loaded other-side records (pre-checking current links) and render the table. */
    _renderTable(): void;
    /** Debounced server-side search of the other side (resets to page 0). @param {string} pTerm */
    searchSide(pTerm: string): void;
    /** Load the next page of the other side and append it. @return {Promise<void>} */
    loadMore(): Promise<void>;
    /**
     * Toggle a row's checked state (the row click). Updates the selection map + row class + stats.
     * @param {string|number} pOtherID
     */
    toggleRow(pOtherID: string | number): void;
    /**
     * Select / clear all the LOADED rows (the header checkbox). Only affects records currently loaded — a
     * linked record on an un-loaded page is left untouched (it stays in the selection/link maps), so this
     * never silently unlinks something off-screen.
     */
    toggleSelectAll(): void;
    /**
     * Diff the current checked state against the link snapshot: `toCreate` are ids checked now but not
     * originally linked; `toRemove` are the join records originally linked but now unchecked. Iterating the
     * MAPS (not the rendered rows) is what makes an off-screen linked row a correct no-op.
     * @return {{ toCreate: Array<string>, toRemove: Array<Record<string, any>> }}
     */
    _computeReconcileDiff(): {
        toCreate: Array<string>;
        toRemove: Array<Record<string, any>>;
    };
    /** Recompute the pending-change stats line + the Apply button's enabled state. */
    updateStats(): void;
    /**
     * Apply the staged changes — create the newly-checked joins and remove the newly-unchecked ones (confirm
     * via the host modal), then repaint (which re-seeds from the now-current links, self-healing any partial
     * failure).
     * @return {Promise<void>}
     */
    applyReconcile(): Promise<void>;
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
    /**
     * Non-blocking notification via the host modal's toast, when available.
     * @param {string} pMessage @param {string} pType
     */
    _toast(pMessage: string, pType: string): void;
}
declare namespace viewRecordSetAssociateBulk {
    export { _DEFAULT_CONFIGURATION_AssociateBulk as default_configuration };
}
import libPictView = require("pict-view");
/**
 * The Bulk Associate screen — a purpose-built page for reconciling one anchor's joins in a single pass
 * ("which books belong to THIS store?"). The anchor recordset (the route's `:RecordSet`) is one side of
 * the association; the user picks an anchor record, then sees a searchable, paged table of the OTHER
 * side's records with a checkbox each. The rows currently joined to the anchor are PRE-CHECKED; checking a
 * new row stages an add, unchecking a linked row stages a remove, and "Apply changes" commits both at once
 * (create the newly-checked joins, delete the newly-unchecked ones). This makes the screen reflect the
 * current associations as one editable whole rather than an add-only picker.
 *
 * Registered ONCE by the metacontroller as `RSP-RecordSet-Associate` and parameterized by route:
 *   /PSRS/:RecordSet/Associate/:Association
 *   /PSRS/:RecordSet/Associate/:Association/:AnchorID
 *
 * Light opt-in: a recordset advertises the screen in its nav by listing `RecordSetBulkAssociations`, but
 * the route works for any association whose side matches `:RecordSet`. Data flows through the shared
 * `RecordSetAssociationManager` (listAssociatedRecords + fetchSidePage + createJoin/removeJoin); the anchor
 * picker comes from `pict-section-picker` (soft dependency); column visibility persists through the
 * `ColumnDataProvider`. The other-side table needs no picker — a nice robustness win over the old cull-picker.
 */
/** @type {Record<string, any>} */
declare const _DEFAULT_CONFIGURATION_AssociateBulk: Record<string, any>;
//# sourceMappingURL=RecordSet-AssociateBulk.d.ts.map