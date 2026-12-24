export = PictRecordSetAssociationManager;
/**
 * Central registry + data layer for joined-entity ASSOCIATIONS (the `XxxYyyJoin` convention: a join
 * row carrying its own `ID<Join>` plus an `ID<X>` and an `ID<Y>` pointing at either side).
 *
 * One `Association` is defined ONCE, symmetrically, with a `SideA` and a `SideB`. The UI (the
 * read-tab Association Editor and the Bulk Associate screen) resolves which side is "this side" by
 * matching the rendering recordset's name against the two sides — so opting Book→Authors and
 * Author→Books in are independent, light-config decisions.
 *
 * All join + display reads/writes go through the shared, cached `pict.EntityProvider` (the same one
 * the picker uses), so there is no bespoke REST plumbing and lookups de-duplicate across the app.
 */
declare class PictRecordSetAssociationManager extends libPictProvider {
    constructor(pFable: any, pOptions: any, pServiceHash: any);
    /** @type {import('pict')} */
    pict: import("pict");
    /** @type {Record<string, Record<string, any>>} - Registered associations keyed by hash. */
    associations: Record<string, Record<string, any>>;
    /** @type {Record<string, any>} - Lazily-created EntityProviders scoped to a non-default URL prefix. */
    _scopedEntityProviders: Record<string, any>;
    /** @type {string} - EntityProvider cache scope for join-list reads; cleared on every join write so
     * the editor and pickers never show a stale (cached) association list after an add or remove. */
    _cacheScope: string;
    /**
     * Invalidate the cached join-list reads after a write so the next list reflects it immediately
     * (pict's EntityProvider caches getEntitySet by filter for ~10s; clearScope no-ops on the default
     * empty scope, which is why join reads run under a dedicated scope).
     * @param {Record<string, any>} pEntityProvider - the (scoped) EntityProvider used for the join.
     */
    _clearAssociationCache(pEntityProvider: Record<string, any>): void;
    /**
     * Normalize one side definition, filling the light-config defaults: `Entity` falls back to
     * `RecordSet`, `IDField` to `ID<Entity>`, `DisplayField` to `Name`, `SearchFields` to
     * `[DisplayField]`, and `Sort` to `DisplayField`.
     *
     * @param {Record<string, any>} pSide
     * @return {Record<string, any>}
     */
    _normalizeSide(pSide: Record<string, any>): Record<string, any>;
    /**
     * Normalize a side's TableColumns into `{ Key, DisplayName, Template? }` entries (string shorthand →
     * `{ Key, DisplayName: Key }`). Defaults to a single column on the DisplayField when unset.
     *
     * @param {Array<string|Record<string, any>>|undefined} pColumns @param {string} pDisplayField
     * @return {Array<Record<string, any>>}
     */
    _normalizeColumns(pColumns: Array<string | Record<string, any>> | undefined, pDisplayField: string): Array<Record<string, any>>;
    /**
     * Build a FoxHound LIKE filter for a search term across one or more fields (single → AND, multiple →
     * OR'd in a paren group), mirroring the picker's entity search. Used by the matrix table fetch.
     *
     * @param {Array<string>} pSearchFields @param {string} pTerm
     * @return {string}
     */
    _buildSearchFilter(pSearchFields: Array<string>, pTerm: string): string;
    /**
     * URL-encode each value and comma-join, for `INN`/`NIN` filter lists. Numeric ids pass through; this
     * keeps string keys (e.g. manifest names with spaces) intact when a side is keyed by a name column.
     * @param {Array<string|number>} pValues
     * @return {string}
     */
    _encodeList(pValues: Array<string | number>): string;
    /**
     * Fetch one page of a side's records for the matrix table (search across its SearchFields + optional
     * Sort, offset/limit paging). Returns the raw records + a `hasMore` flag.
     *
     * @param {string} pAssociationHash @param {string} pRecordSetName
     * @param {string} pSearch @param {number} pCursor @param {number} pPageSize
     * @return {Promise<{records: Array<Record<string, any>>, hasMore: boolean}>}
     */
    fetchSidePage(pAssociationHash: string, pRecordSetName: string, pSearch: string, pCursor: number, pPageSize: number): Promise<{
        records: Array<Record<string, any>>;
        hasMore: boolean;
    }>;
    /**
     * Register (or replace) an association definition.
     *
     * @param {string} pHash - Unique association hash (the `Association` key hosts reference).
     * @param {Record<string, any>} pDefinition - `{ JoinEntity, JoinURLPrefix?, DefaultJoinValues?, SideA, SideB }`.
     * @return {Record<string, any>|false} The normalized association, or false on invalid input.
     */
    addAssociation(pHash: string, pDefinition: Record<string, any>): Record<string, any> | false;
    /**
     * @param {string} pHash
     * @return {Record<string, any>|undefined}
     */
    getAssociation(pHash: string): Record<string, any> | undefined;
    /**
     * The hashes of every registered association that has the given recordset on either side (matched by
     * RecordSet or Entity, the same way resolveSides matches). Drives reassociation-on-delete: to reassign
     * a record's relationships before deleting it, we need every many-to-many join it participates in.
     *
     * @param {string} pRecordSetName
     * @return {Array<string>}
     */
    getAssociationsForRecordSet(pRecordSetName: string): Array<string>;
    /**
     * Resolve which side of an association is "this side" (the rendering recordset) vs the "other side"
     * (the one being associated). Matches on `RecordSet` first, then `Entity`.
     *
     * @param {string} pAssociationHash
     * @param {string} pThisRecordSetName
     * @return {{ association: Record<string, any>, thisSide: Record<string, any>, otherSide: Record<string, any> }|false}
     */
    resolveSides(pAssociationHash: string, pThisRecordSetName: string): {
        association: Record<string, any>;
        thisSide: Record<string, any>;
        otherSide: Record<string, any>;
    } | false;
    /**
     * The EntityProvider to use for a given URL prefix. The shared (cached) `pict.EntityProvider` for the
     * default prefix; a lazily-created, prefix-scoped instance otherwise (mirrors the recordset provider).
     *
     * @param {string} [pURLPrefix]
     * @return {any}
     */
    _entityProvider(pURLPrefix?: string): any;
    /**
     * The join entity's identity column for an association (`ID<JoinEntity>`).
     * @param {Record<string, any>} pAssociation
     * @return {string}
     */
    getJoinIDField(pAssociation: Record<string, any>): string;
    /**
     * Compose a side's ChipFields into display chip strings for a record — the same `ISBN` / `{Field,
     * Label, Template}` spec the picker's EntityTags uses, so the editor's current-associations list shows
     * the same disambiguation chips as the add picker.
     *
     * They hold what the record says. Whoever draws them makes that safe, as the editor does for an app with RecordSetEscapeText.
     *
     * @param {Array<string|Record<string, any>>} pChipFields
     * @param {Record<string, any>} pRecord
     * @return {Array<any>}
     */
    composeChips(pChipFields: Array<string | Record<string, any>>, pRecord: Record<string, any>): Array<any>;
    /**
     * Fetch the raw join rows for one anchor record (this side's id).
     *
     * @param {string} pAssociationHash
     * @param {string} pThisRecordSetName
     * @param {string|number} pThisID
     * @param {boolean} [pMustRead] - Reject when the rows cannot be read, instead of giving an empty list.
     * @return {Promise<Array<Record<string, any>>>}
     */
    listJoinRecords(pAssociationHash: string, pThisRecordSetName: string, pThisID: string | number, pMustRead?: boolean): Promise<Array<Record<string, any>>>;
    /**
     * Fetch the join rows for MANY "this side" ids at once (`FBL~<thisIDField>~INN~<ids>`). Drives the
     * dual-column matrix screen's existing-pair dedup, so cross-linking never creates duplicate joins.
     *
     * @param {string} pAssociationHash
     * @param {string} pThisRecordSetName
     * @param {Array<string|number>} pThisIDs
     * @return {Promise<Array<Record<string, any>>>}
     */
    listJoinRecordsForIDs(pAssociationHash: string, pThisRecordSetName: string, pThisIDs: Array<string | number>): Promise<Array<Record<string, any>>>;
    /**
     * The other-side ids currently associated with one anchor record (for culling the picker).
     *
     * @param {string} pAssociationHash
     * @param {string} pThisRecordSetName
     * @param {string|number} pThisID
     * @return {Promise<Array<any>>}
     */
    /**
     * Does this join row reference a real other-side record? An unset key (undefined / null / '') is
     * not an association; nor is 0 / '0' on an id-keyed side, where 0 is never a real auto-increment id
     * (Meadow ids start at 1). Some hosts park sentinel rows in the join table — e.g. a "default set"
     * keyed by IDProject = 0 that a SynthesizeDefaults hook reads — and those must not surface as broken
     * "#0" rows in the editor. The 0-guard is gated to id-keyed sides (JoinField === IDField) so a
     * name-keyed side, where '0' could pathologically be a real key, is never affected.
     *
     * @param {Record<string, any>} pJoin - a join row.
     * @param {Record<string, any>} pOtherSide - the resolved other side.
     * @return {Boolean}
     */
    _joinReferencesRealRecord(pJoin: Record<string, any>, pOtherSide: Record<string, any>): boolean;
    listAssociatedIDs(pAssociationHash: any, pThisRecordSetName: any, pThisID: any): Promise<any[]>;
    /**
     * Resolve the other-side records currently associated with one anchor, decorated for the list UI:
     * `{ JoinID, OtherID, Display, OtherRecord, JoinRecord }`. One join row per item (so the remove
     * button can delete the exact join record), with the other-side display resolved in a single
     * `FBL~<otherIDField>~INN~<ids>` fetch.
     *
     * @param {string} pAssociationHash
     * @param {string} pThisRecordSetName
     * @param {string|number} pThisID
     * @return {Promise<Array<Record<string, any>>>}
     */
    listAssociatedRecords(pAssociationHash: string, pThisRecordSetName: string, pThisID: string | number): Promise<Array<Record<string, any>>>;
    /**
     * Create one join row linking an anchor record to an other-side record. Stamps any configured
     * `DefaultJoinValues` (e.g. a constant tenant id). The join's GUID is auto-generated server-side.
     *
     * @param {string} pAssociationHash
     * @param {string} pThisRecordSetName
     * @param {string|number} pThisID
     * @param {string|number} pOtherID
     * @param {Record<string, any>} [pJoinValues] - Optional extra columns to stamp on the join row (e.g.
     *   per-association config like { Journal: 1, Ordinal: 3 } from a synthesized default).
     * @return {Promise<Record<string, any>>}
     */
    createJoin(pAssociationHash: string, pThisRecordSetName: string, pThisID: string | number, pOtherID: string | number, pJoinValues?: Record<string, any>): Promise<Record<string, any>>;
    /**
     * Delete one join row (the row a list item carries as `JoinRecord`, or any record with the join id).
     *
     * @param {string} pAssociationHash
     * @param {Record<string, any>} pJoinRecord
     * @param {string} [pThisRecordSetName] - The record set the user works on, for its RecordSetRejectRefusedWrites.
     * @return {Promise<Record<string, any>>}
     */
    removeJoin(pAssociationHash: string, pJoinRecord: Record<string, any>, pThisRecordSetName?: string): Promise<Record<string, any>>;
    /**
     * Update the config columns of an existing join row (a "rich" join's per-association settings, e.g.
     * Journal / Spreadsheet / Ordinal). Merges pValues over the join record and PUTs it.
     *
     * @param {string} pAssociationHash
     * @param {Record<string, any>} pJoinRecord - the full join row (as carried by listAssociatedRecords).
     * @param {Record<string, any>} pValues - the columns to change.
     * @param {string} [pThisRecordSetName] - The record set the user works on, for its RecordSetRejectRefusedWrites.
     * @return {Promise<Record<string, any>>}
     */
    updateJoin(pAssociationHash: string, pJoinRecord: Record<string, any>, pValues: Record<string, any>, pThisRecordSetName?: string): Promise<Record<string, any>>;
    /**
     * Repoint every join row that references `pFromID` (on the given recordset's side) so it references
     * `pToID` instead — the many-to-many half of reassociation-on-delete ("this author's books now belong
     * to that author"). For each of the from-record's joins: if `pToID` is ALREADY joined to the same
     * other-side record, the from-join is deleted (repointing it would create a duplicate pair); otherwise
     * the join's this-side column is repointed via a minimal update, which preserves any rich-join config
     * columns (Journal/Ordinal/…). `pToID`'s existing joins are snapshotted up front so the dedup read is
     * clean, and each repoint extends the dedup set so two from-joins to the same other-side record can't
     * duplicate either.
     *
     * @param {string} pAssociationHash
     * @param {string} pThisRecordSetName - the recordset being deleted-from (pFromID and pToID are ids on THIS side).
     * @param {string|number} pFromID - the id being removed; its joins move away.
     * @param {string|number} pToID - the replacement id; the joins move to it.
     * @return {Promise<{ repointed: number, deletedDuplicate: number, failed: number }>}
     */
    repointJoins(pAssociationHash: string, pThisRecordSetName: string, pFromID: string | number, pToID: string | number): Promise<{
        repointed: number;
        deletedDuplicate: number;
        failed: number;
    }>;
    /**
     * The per-join config columns an association exposes as inline-editable (empty for a plain join).
     * @param {string} pAssociationHash
     * @return {Array<Record<string, any>>}
     */
    getJoinEditableFields(pAssociationHash: string): Array<Record<string, any>>;
    /**
     * Whether an association has a host-provided defaults synthesizer registered.
     * @param {string} pAssociationHash
     * @return {boolean}
     */
    hasDefaultSynthesizer(pAssociationHash: string): boolean;
    /**
     * Synthesize default associations for one anchor record — THE consistent defaults lifecycle function.
     * PSRS owns the "apply" half (dedupe against existing joins, then createJoin each new one with its
     * config); the host owns only WHAT the defaults are, via the association's overridable
     * `SynthesizeDefaults(context)` hook. No-op when no hook is registered.
     *
     * The hook receives `{ association, thisSide, otherSide, thisID, existingJoins, manager, pict }` and
     * returns `Array<{ value, joinValues? }>` — `value` is the OTHER side's key value (what goes in the
     * join's other JoinField), `joinValues` is optional extra config to stamp on that join row.
     *
     * @param {string} pAssociationHash
     * @param {string} pThisRecordSetName
     * @param {string|number} pThisID
     * @return {Promise<{ created: number, skipped: number }>}
     */
    synthesizeDefaults(pAssociationHash: string, pThisRecordSetName: string, pThisID: string | number): Promise<{
        created: number;
        skipped: number;
    }>;
    /**
     * Build a `createEntityPicker` config for one side, optionally culling a live set of ids (a function
     * so the cull re-evaluates on every search as associations change).
     *
     * @param {Record<string, any>} pSide - A normalized side.
     * @param {(() => Array<any>)|false} pGetExcludedIDsFn - Returns ids to exclude (NIN), or falsy for none.
     * @param {Record<string, any>} [pOverrides] - Extra picker options (DestinationAddress, ValueAddress, Mode, OnChange, …).
     * @param {Record<string, any>} [pPriorityContext] - Anchor context merged into a function-form PriorityValues
     *   resolver's argument (e.g. `{ ThisID, ThisRecordSet }`), so a host pin can be derived from the anchor record.
     * @return {Record<string, any>}
     */
    _pickerConfigForSide(pSide: Record<string, any>, pGetExcludedIDsFn: (() => Array<any>) | false, pOverrides?: Record<string, any>, pPriorityContext?: Record<string, any>): Record<string, any>;
    /**
     * Picker config for the OTHER side of an association (the records being associated), culling the
     * currently-associated ids.
     *
     * @param {string} pAssociationHash
     * @param {string} pThisRecordSetName
     * @param {(() => Array<any>)|false} pGetExcludedIDsFn
     * @param {Record<string, any>} [pOverrides]
     * @param {Record<string, any>} [pAnchorContext] - The anchor record context (e.g. `{ ThisID, ThisRecordSet }`),
     *   passed to a function-form PriorityValues resolver on the other side so a pin can be derived from the anchor.
     * @return {Record<string, any>|false}
     */
    buildOtherPickerConfig(pAssociationHash: string, pThisRecordSetName: string, pGetExcludedIDsFn: (() => Array<any>) | false, pOverrides?: Record<string, any>, pAnchorContext?: Record<string, any>): Record<string, any> | false;
    /**
     * Picker config for the ANCHOR side of an association (the bulk screen's "pick a record to associate
     * to" control). No cull.
     *
     * @param {string} pAssociationHash
     * @param {string} pAnchorRecordSetName
     * @param {Record<string, any>} [pOverrides]
     * @return {Record<string, any>|false}
     */
    buildAnchorPickerConfig(pAssociationHash: string, pAnchorRecordSetName: string, pOverrides?: Record<string, any>): Record<string, any> | false;
}
declare namespace PictRecordSetAssociationManager {
    export { _DEFAULT_PROVIDER_CONFIGURATION as default_configuration };
}
import libPictProvider = require("pict-provider");
/** @type {Record<string, any>} */
declare const _DEFAULT_PROVIDER_CONFIGURATION: Record<string, any>;
//# sourceMappingURL=RecordSet-AssociationManager.d.ts.map