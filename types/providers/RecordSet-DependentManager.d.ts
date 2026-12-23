export = PictRecordSetDependentManager;
/**
 * Registry + data layer for ONE-TO-MANY dependents: child entities that carry a foreign-key column
 * pointing back at a recordset's id (e.g. a `Sample` row with an `IDItem` column pointing at the `Item`
 * it belongs to). This is the one-to-many counterpart to the many-to-many `RecordSetAssociationManager`,
 * and it exists for reassociation-on-delete: when a duplicate parent record is deleted, its dependent
 * children are repointed to a replacement parent FIRST so they are never orphaned.
 *
 * Declared per recordset via `RecordSetDependents: [{ Entity, FKField, Title?, DisplayField?, SearchFields?,
 * ChildIDField?, URLPrefix? }]` and registered by the metacontroller. All reads/writes flow through the
 * shared, cached `pict.EntityProvider` (the same one associations + the recordset providers use).
 */
declare class PictRecordSetDependentManager extends libPictProvider {
    constructor(pFable: any, pOptions: any, pServiceHash: any);
    /** @type {import('pict')} */
    pict: import("pict");
    /** @type {Record<string, Array<Record<string, any>>>} - Normalized dependents keyed by recordset name. */
    dependents: Record<string, Array<Record<string, any>>>;
    /** @type {Record<string, any>} - Lazily-created EntityProviders scoped to a non-default URL prefix. */
    _scopedEntityProviders: Record<string, any>;
    /** @type {string} - EntityProvider cache scope for dependent-list reads; cleared after every repoint. */
    _cacheScope: string;
    /**
     * The EntityProvider for a URL prefix — the shared cached one for the default prefix, else a lazily
     * created prefix-scoped instance (mirrors the association manager + recordset provider).
     * @param {string} [pURLPrefix]
     * @return {any}
     */
    _entityProvider(pURLPrefix?: string): any;
    /**
     * Invalidate the cached dependent-list reads after a write so a subsequent list reflects it immediately.
     * @param {Record<string, any>} pEntityProvider
     */
    _clearDependentCache(pEntityProvider: Record<string, any>): void;
    /**
     * Normalize one dependent definition, filling the light-config defaults: `ChildIDField` falls back to
     * `ID<Entity>`, `DisplayField` to `Name`, `SearchFields` to `[DisplayField]`, `Title` to `Entity`.
     *
     * @param {Record<string, any>} pDependent
     * @return {Record<string, any>|false} The normalized dependent, or false when it is missing Entity/FKField.
     */
    _normalizeDependent(pDependent: Record<string, any>): Record<string, any> | false;
    /**
     * Register the one-to-many dependents for a recordset (replaces any previously registered set).
     *
     * @param {string} pRecordSetName
     * @param {Array<Record<string, any>>} pDependents
     * @return {Array<Record<string, any>>} The normalized, registered dependents.
     */
    addDependents(pRecordSetName: string, pDependents: Array<Record<string, any>>): Array<Record<string, any>>;
    /**
     * The normalized dependents registered for a recordset (empty when none).
     * @param {string} pRecordSetName
     * @return {Array<Record<string, any>>}
     */
    getDependentsForRecordSet(pRecordSetName: string): Array<Record<string, any>>;
    /**
     * Fetch the child records currently pointing at an id through a dependent's FK column.
     *
     * @param {Record<string, any>} pDependent - a normalized dependent.
     * @param {string|number} pParentID
     * @param {boolean} [pMustRead] - Reject when the list cannot be read, instead of giving an empty one.
     * @return {Promise<Array<Record<string, any>>>}
     */
    listDependentRecords(pDependent: Record<string, any>, pParentID: string | number, pMustRead?: boolean): Promise<Array<Record<string, any>>>;
    /**
     * Repoint every child of `pFromID` (through the dependent's FK column) to `pToID` — the one-to-many
     * half of reassociation-on-delete. Each child gets a MINIMAL update (`{ childID, FKField: toID }`);
     * this relies on Meadow-endpoints treating a partial body as a partial update, the same assumption the
     * association manager's `updateJoin` makes. No dedup is needed — a foreign key simply repoints.
     *
     * @param {Record<string, any>} pDependent - a normalized dependent.
     * @param {string|number} pFromID
     * @param {string|number} pToID
     * @param {string} [pRecordSetName] - The record set the two ids are of. With RecordSetRejectRefusedWrites, on it or in the
     *   app, what the API refuses to list or to change counts as failed.
     * @return {Promise<{ repointed: number, failed: number }>}
     */
    repointDependent(pDependent: Record<string, any>, pFromID: string | number, pToID: string | number, pRecordSetName?: string): Promise<{
        repointed: number;
        failed: number;
    }>;
}
declare namespace PictRecordSetDependentManager {
    export { _DEFAULT_PROVIDER_CONFIGURATION as default_configuration };
}
import libPictProvider = require("pict-provider");
/** @type {Record<string, any>} */
declare const _DEFAULT_PROVIDER_CONFIGURATION: Record<string, any>;
//# sourceMappingURL=RecordSet-DependentManager.d.ts.map