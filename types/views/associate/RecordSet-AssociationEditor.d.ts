export = viewRecordSetAssociationEditor;
declare class viewRecordSetAssociationEditor extends libPictView {
    constructor(pFable: any, pOptions: any, pServiceHash: any);
    /** @type {import('pict')} */
    pict: import("pict");
    _otherIDs: any[];
    _lastItems: any[];
    _autoSynthesizedFor: string;
    /** @return {any} The association manager provider. */
    get manager(): any;
    /** @return {string} A DOM/address-safe key derived from this instance's Hash. */
    get safeKey(): string;
    /**
     * Load the current associations and (re)paint the whole widget, then mount the picker. This is the
     * editor's entry point — the read view's Association tab calls it (not the framework `render()`),
     * so the async data load happens before the template renders (the read-view pattern).
     *
     * @return {Promise<boolean>}
     */
    renderEditor(): Promise<boolean>;
    /**
     * Create (or reconfigure) the other-side entity picker into its host element and render it. The
     * picker's BaseFilter culls the currently-associated ids via a closure over `this._otherIDs`, so it
     * re-evaluates on every search as associations change.
     *
     * @param {Record<string, any>} pSides - resolved sides from the manager.
     * @param {string} pPickerHostID - the picker host element id.
     */
    _mountPicker(pSides: Record<string, any>, pPickerHostID: string): void;
    /** Move focus to the Add button so a single-select pick can be committed by pressing Enter. */
    _focusAddButton(): void;
    /**
     * Commit the staged selection(s) — the Add button (and Enter). Reads the picker's value: a single
     * scalar, or (multi mode) an array of ids. Creates a join for each, then reloads + repaints so the
     * new rows appear and are culled from the picker.
     *
     * @return {Promise<void>}
     */
    addStaged(): Promise<void>;
    /**
     * Remove one association (a list row's remove handler). Confirms via the host modal, deletes the
     * join, then reloads + repaints.
     *
     * @param {string|number} pJoinID - the join record id to delete.
     * @return {Promise<void>}
     */
    removeItem(pJoinID: string | number): Promise<void>;
    /**
     * Derive a read-only lifecycle badge from a join record's conventional date columns, so an expired
     * (or not-yet-effective) association is obvious at a glance — e.g. an expired material↔producer link
     * where the row would otherwise look identical to an active one. Zero-config: it keys off the
     * `ExpirationDate` / `EffectiveDate` columns when present. Returns a one-or-zero-element slot.
     * @param {Record<string, any>} pJoinRecord
     * @return {Array<Record<string, any>>}
     */
    _computeStatusBadge(pJoinRecord: Record<string, any>): Array<Record<string, any>>;
    /**
     * Shape an association's editable join-config fields into per-row render data (current value + the
     * kind flags the row template dispatches on).
     * @param {Array<Record<string, any>>} pFields - the association's JoinEditableFields.
     * @param {Record<string, any>} pItem - one decorated association row (carries its JoinRecord).
     * @return {Array<Record<string, any>>}
     */
    _buildEditFields(pFields: Array<Record<string, any>>, pItem: Record<string, any>): Array<Record<string, any>>;
    /**
     * Persist one per-join config change (a "rich" join's editable column). Writes through to the join
     * row in place so focus is kept; reverts to the server state on failure.
     * @param {string|number} pJoinID @param {string} pField @param {any} pValue
     * @return {Promise<void>}
     */
    updateField(pJoinID: string | number, pField: string, pValue: any): Promise<void>;
    /**
     * Seed the default associations for this anchor via the association's `SynthesizeDefaults` hook (the
     * "Add defaults" button). PSRS dedupes + creates; the host decides what the defaults are. Reloads after.
     * @return {Promise<void>}
     */
    synthesizeDefaults(): Promise<void>;
    /**
     * Non-blocking notification via the host modal's toast, when available.
     * @param {string} pMessage @param {string} pType
     */
    _toast(pMessage: string, pType: string): void;
}
declare namespace viewRecordSetAssociationEditor {
    export { _DEFAULT_CONFIGURATION_AssociationEditor as default_configuration };
}
import libPictView = require("pict-view");
/**
 * The Association Editor — a small, embeddable widget that manages one many-to-many association from
 * the perspective of a single anchor record (e.g. the Authors of THIS book). It renders:
 *   - a searchable entity picker of the OTHER side, with the currently-associated rows culled out, and
 *   - a list of the current associations, each with a remove button.
 *
 * It is instantiated once per (anchor recordset, association) by the read view's Association tab, with
 * a unique Hash. All join + display data flows through the shared `RecordSetAssociationManager`; the
 * picker comes from `pict-section-picker` (a soft dependency — the host registers it as
 * `Pict-Section-Picker`). Instance-specific state is passed via the render Record (not a per-instance
 * AppData address), so the shared templates stay address-stable across instances.
 *
 * Configuration (set by the read view when it creates the instance):
 *   - AssociationHash {string}  - the association to manage.
 *   - ThisRecordSet {string}    - the anchor recordset name (resolves which side is "this side").
 *   - ThisID {string|number}    - the anchor record's id (re-set before each render).
 *   - DefaultDestinationAddress - the tab body to render into.
 *   - PickerMode {'single'|'multi'} - the add control: 'single' (default) stages one pick that an
 *       explicit Add button (or Enter) commits; 'multi' stages chips that one Add commits together.
 *       Driven from the RecordSetReadTabs Association entry's PickerMode.
 */
/** @type {Record<string, any>} */
declare const _DEFAULT_CONFIGURATION_AssociationEditor: Record<string, any>;
//# sourceMappingURL=RecordSet-AssociationEditor.d.ts.map