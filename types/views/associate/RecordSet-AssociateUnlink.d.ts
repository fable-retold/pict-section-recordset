export = viewRecordSetAssociateUnlink;
declare class viewRecordSetAssociateUnlink extends libPictView {
    constructor(pFable: any, pOptions: any, pServiceHash: any);
    /** @type {import('pict') & { PictSectionRecordSet: any }} */
    pict: import("pict") & {
        PictSectionRecordSet: any;
    };
    _associationHash: any;
    _anchorSide: any;
    _otherSide: any;
    _anchorID: any;
    _items: any[];
    _selected: {};
    _search: string;
    /** @return {any} The association manager provider. */
    get manager(): any;
    /** @return {any} The column-visibility persistence provider (localStorage; host-overridable). */
    get columnProvider(): any;
    /** A DOM/address-safe key for this screen. */
    get safeKey(): string;
    addRoutes(pPictRouter: any): boolean;
    /**
     * Route handler — resolve the association + anchor side, then paint.
     * @param {Record<string, any>} pRoutePayload
     */
    handleUnlinkRoute(pRoutePayload: Record<string, any>): Promise<boolean>;
    /** @return {string} */
    _anchorLabel(): string;
    /** @return {string} */
    _otherLabel(): string;
    /** Persistence scope for this anchor side's column visibility (distinct from list/matrix scopes). */
    _columnScope(): string;
    /**
     * Paint the screen shell and mount the anchor picker; load + render the table when an anchor is set.
     * @return {Promise<boolean>}
     */
    renderUnlink(): Promise<boolean>;
    /** Mount the anchor (this side) picker — single select, preselected to the current anchor. */
    _mountAnchorPicker(pHostID: any): void;
    /**
     * The anchor picker's OnChange — load that anchor's links and repaint.
     * @param {string|number} pAnchorID @return {Promise<void>}
     */
    selectAnchor(pAnchorID: string | number): Promise<void>;
    /** Effective visibility for a column (stored override wins, else `!DefaultHidden`). */
    _isColumnVisible(pCol: any): boolean;
    /** @return {Array<Record<string, any>>} The currently-visible other-side columns. */
    _visibleColumns(): Array<Record<string, any>>;
    /** @return {Array<Record<string, any>>} The items matching the current search filter (client-side). */
    _filteredItems(): Array<Record<string, any>>;
    /** Build the row models for the (filtered) current associations and render the table. */
    _renderTable(): void;
    /** Debounced client-side filter of the loaded links. @param {string} pTerm */
    searchItems(pTerm: string): void;
    /**
     * Toggle a link's selection (the row click). Updates the set + row state + stats.
     * @param {string|number} pJoinID
     */
    toggleRow(pJoinID: string | number): void;
    /** Select-all / clear-all the currently-filtered rows (the header checkbox). */
    toggleSelectAll(): void;
    /** @return {number} */
    _selectedCount(): number;
    /** Recompute the stats line + the unlink button's enabled state. */
    updateStats(): void;
    /**
     * Remove every selected link (confirm via the host modal), then reload the anchor's links + repaint.
     * @return {Promise<void>}
     */
    unlinkSelected(): Promise<void>;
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
    /** Non-blocking notification via the host modal's toast, when available. */
    _toast(pMessage: any, pType: any): void;
}
declare namespace viewRecordSetAssociateUnlink {
    export { _DEFAULT_CONFIGURATION_AssociateUnlink as default_configuration };
}
import libPictView = require("pict-view");
/**
 * The Bulk Unlink screen — the removal counterpart to Assign/Matrix. Pick one anchor record (a specific
 * book OR a specific store), see ALL of its current associations in a selectable record table
 * (configurable columns + a column chooser + search), check the ones to drop, and "Unlink selected"
 * deletes those join rows at once. The anchor side is the route's `:AnchorRecordSet`, so the same screen
 * unlinks from either side.
 *
 * Registered ONCE by the metacontroller as `RSP-RecordSet-AssociateUnlink` and parameterized by route:
 *   /PSRS/AssociateUnlink/:Association/:AnchorRecordSet
 *   /PSRS/AssociateUnlink/:Association/:AnchorRecordSet/:AnchorID
 *
 * Data flows through the shared `RecordSetAssociationManager` (listAssociatedRecords + removeJoin);
 * column visibility persists through the `ColumnDataProvider` (the same host-overridable seam).
 */
/** @type {Record<string, any>} */
declare const _DEFAULT_CONFIGURATION_AssociateUnlink: Record<string, any>;
//# sourceMappingURL=RecordSet-AssociateUnlink.d.ts.map