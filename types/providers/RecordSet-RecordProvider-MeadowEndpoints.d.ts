export = MeadowEndpointsRecordSetProvider;
/**
 * @typedef {import('./RecordSet-RecordProvider-Base.js').RecordSetFilter} RecordSetFilter
 * @typedef {import('./RecordSet-RecordProvider-Base.js').RecordSetResult} RecordSetResult
 */
/**
 * Class representing a data change detection provider for Pict dynamic forms.
 * @extends libRecordSetProviderBase
 */
declare class MeadowEndpointsRecordSetProvider extends libRecordSetProviderBase {
    /** @type {import('pict') & {
     *      log: any,
     *      services:
     *      {
     *			PictSectionRecordSet: InstanceType<import('../Pict-Section-RecordSet.js')>,
     *			[key: string]: any,
     *		},
     *      instantiateServiceProviderWithoutRegistration: (hash: String) => any,
     *      PictSectionRecordSet: InstanceType<import('../Pict-Section-RecordSet.js')>
     *  }} */
    pict: import("pict") & {
        log: any;
        services: {
            PictSectionRecordSet: InstanceType<{
                new (pFable: any, pOptions: any, pServiceHash: any): import("../services/RecordsSet-MetaController.js");
                default_configuration: Record<string, any>;
                isFableService: boolean;
                CoreServiceProviderBase: typeof import("fable-serviceproviderbase");
                PictRecordSetApplication: typeof import("../application/Pict-Application-RecordSet.js");
                RecordSetProviderBase: typeof libRecordSetProviderBase;
                RecordSetProviderMeadowEndpoints: typeof MeadowEndpointsRecordSetProvider;
                ColumnDataProvider: typeof import("./Column-Data-Provider.js");
                AssociationManager: typeof import("./RecordSet-AssociationManager.js");
                DependentManager: typeof import("./RecordSet-DependentManager.js");
                CardManager: typeof import("./RecordSet-CardManager.js");
                AssociationEditorView: typeof import("../views/associate/RecordSet-AssociationEditor.js");
                AssociateBulkView: typeof import("../views/associate/RecordSet-AssociateBulk.js");
                AssociateMatrixView: typeof import("../views/associate/RecordSet-AssociateMatrix.js");
                AssociateUnlinkView: typeof import("../views/associate/RecordSet-AssociateUnlink.js");
                BulkDeleteView: typeof import("../views/delete/RecordSet-BulkDelete.js");
            }>;
            [key: string]: any;
        };
        instantiateServiceProviderWithoutRegistration: (hash: string) => any;
        PictSectionRecordSet: InstanceType<{
            new (pFable: any, pOptions: any, pServiceHash: any): import("../services/RecordsSet-MetaController.js");
            default_configuration: Record<string, any>;
            isFableService: boolean;
            CoreServiceProviderBase: typeof import("fable-serviceproviderbase");
            PictRecordSetApplication: typeof import("../application/Pict-Application-RecordSet.js");
            RecordSetProviderBase: typeof libRecordSetProviderBase;
            RecordSetProviderMeadowEndpoints: typeof MeadowEndpointsRecordSetProvider;
            ColumnDataProvider: typeof import("./Column-Data-Provider.js");
            AssociationManager: typeof import("./RecordSet-AssociationManager.js");
            DependentManager: typeof import("./RecordSet-DependentManager.js");
            CardManager: typeof import("./RecordSet-CardManager.js");
            AssociationEditorView: typeof import("../views/associate/RecordSet-AssociationEditor.js");
            AssociateBulkView: typeof import("../views/associate/RecordSet-AssociateBulk.js");
            AssociateMatrixView: typeof import("../views/associate/RecordSet-AssociateMatrix.js");
            AssociateUnlinkView: typeof import("../views/associate/RecordSet-AssociateUnlink.js");
            BulkDeleteView: typeof import("../views/delete/RecordSet-BulkDelete.js");
        }>;
    };
    fable: import("pict") & {
        log: any;
        services: {
            PictSectionRecordSet: InstanceType<{
                new (pFable: any, pOptions: any, pServiceHash: any): import("../services/RecordsSet-MetaController.js");
                default_configuration: Record<string, any>;
                isFableService: boolean;
                CoreServiceProviderBase: typeof import("fable-serviceproviderbase");
                PictRecordSetApplication: typeof import("../application/Pict-Application-RecordSet.js");
                RecordSetProviderBase: typeof libRecordSetProviderBase;
                RecordSetProviderMeadowEndpoints: typeof MeadowEndpointsRecordSetProvider;
                ColumnDataProvider: typeof import("./Column-Data-Provider.js");
                AssociationManager: typeof import("./RecordSet-AssociationManager.js");
                DependentManager: typeof import("./RecordSet-DependentManager.js");
                CardManager: typeof import("./RecordSet-CardManager.js");
                AssociationEditorView: typeof import("../views/associate/RecordSet-AssociationEditor.js");
                AssociateBulkView: typeof import("../views/associate/RecordSet-AssociateBulk.js");
                AssociateMatrixView: typeof import("../views/associate/RecordSet-AssociateMatrix.js");
                AssociateUnlinkView: typeof import("../views/associate/RecordSet-AssociateUnlink.js");
                BulkDeleteView: typeof import("../views/delete/RecordSet-BulkDelete.js");
            }>;
            [key: string]: any;
        };
        instantiateServiceProviderWithoutRegistration: (hash: string) => any;
        PictSectionRecordSet: InstanceType<{
            new (pFable: any, pOptions: any, pServiceHash: any): import("../services/RecordsSet-MetaController.js");
            default_configuration: Record<string, any>;
            isFableService: boolean;
            CoreServiceProviderBase: typeof import("fable-serviceproviderbase");
            PictRecordSetApplication: typeof import("../application/Pict-Application-RecordSet.js");
            RecordSetProviderBase: typeof libRecordSetProviderBase;
            RecordSetProviderMeadowEndpoints: typeof MeadowEndpointsRecordSetProvider;
            ColumnDataProvider: typeof import("./Column-Data-Provider.js");
            AssociationManager: typeof import("./RecordSet-AssociationManager.js");
            DependentManager: typeof import("./RecordSet-DependentManager.js");
            CardManager: typeof import("./RecordSet-CardManager.js");
            AssociationEditorView: typeof import("../views/associate/RecordSet-AssociationEditor.js");
            AssociateBulkView: typeof import("../views/associate/RecordSet-AssociateBulk.js");
            AssociateMatrixView: typeof import("../views/associate/RecordSet-AssociateMatrix.js");
            AssociateUnlinkView: typeof import("../views/associate/RecordSet-AssociateUnlink.js");
            BulkDeleteView: typeof import("../views/delete/RecordSet-BulkDelete.js");
        }>;
    };
    /** @type {Record<string, any>} */
    _Schema: Record<string, any>;
    /**
     * Single-flight handle for the deferred `<Entity>/Schema` load, so the
     * background load kicked off at initialization and any on-demand
     * `getRecordSchema()` share one network round-trip (and one filter-schema
     * build). Null when idle / not yet loaded.
     * @type {Promise<Record<string, any> | null> | null}
     */
    _SchemaInitPromise: Promise<Record<string, any> | null> | null;
    /** @type {Record<string, Record<string, any>>} */
    _Experiences: Record<string, Record<string, any>>;
    /** @type {Record<string, Record<string, any>>} */
    _FiltersByField: Record<string, Record<string, any>>;
    /** @return {import('pict/types/source/Pict-Meadow-EntityProvider.js')} */
    get entityProvider(): import("pict/types/source/Pict-Meadow-EntityProvider.js");
    /** @type {import('pict/types/source/Pict-Meadow-EntityProvider.js')} */
    _EntityProvider: import("pict/types/source/Pict-Meadow-EntityProvider.js");
    /**
     * Fetch (and cache) the DISTINCT values of a column present in this recordset's data, via
     * Meadow's `<Entity>s/Distinct/<Column>` endpoint. Drives the `ScopeToRecordSet` filter knob
     * (an entity picker limited to `FBL~<Column>~INN~<these values>`) and the
     * `DistinctSelectedValueList` filter type (a dropdown whose options ARE these values).
     * Cached per column; the cache is cleared on create/update/delete through this provider.
     *
     * @param {string} pColumn
     * @param {{ Filter?: string } | ((pError: Error|null, pValues: Array<any>) => void)} [pOptions] - Optional; `Filter` is a FoxHound stanza appended as `/FilteredTo/<Filter>` on the distinct query.
     * @param {(pError: Error|null, pValues: Array<any>) => void} [fCallback]
     */
    getRecordSetColumnDistinct(pColumn: string, pOptions?: {
        Filter?: string;
    } | ((pError: Error | null, pValues: Array<any>) => void), fCallback?: (pError: Error | null, pValues: Array<any>) => void): void;
    _scopeDistinctCache: any;
    _scopeDistinctInFlight: any;
    /**
     * @return {Array<string>} - The fields to ignore for filter availability.
     */
    get ignoreFilterFields(): Array<string>;
    /**
     * Columns that look like foreign keys but must NOT be prefetched as connected
     * entities. Configure with `IgnoreConnectedEntityFields`.
     *
     * @return {Array<string>} - The field names to skip when inferring connected entities.
     */
    get ignoreConnectedEntityFields(): Array<string>;
    /**
     * Infer which columns are foreign keys worth prefetching as connected entities.
     *
     * Any `ID*` column other than the recordset's own primary key is treated as a
     * reference. That inference is right for a normalized table and wrong for a
     * DENORMALIZED one: a reporting/lake table routinely carries a source id
     * (`IDDocument`, `IDProject`) as plain data, and prefetching it bulk-reads the
     * DECORATED entity endpoint with an INN list of every distinct value on the
     * page — a slow, paged fan-out that blocks the record bind and fetches records
     * nothing renders.
     *
     * Two exclusions:
     *   - `IgnoreConnectedEntityFields`, per recordset, for denormalized columns.
     *   - Lake physical primary keys (`IDC<customer>_<Table>`), always: they do not
     *     name an entity, so the read 404s and aborts the bind.
     *
     * @param {Array<Record<string, any>>} pRecords - The page of records just read.
     * @param {string} pEntity - The recordset's own entity name (its PK is never a reference).
     * @return {Array<string>} - The ID columns to hand to the connected-entity cache.
     */
    inferConnectedEntityIDFields(pRecords: Array<Record<string, any>>, pEntity: string): Array<string>;
    /**
     * Get a record by its ID or GUID.
     *
     * @param {string|number} pIDOrGuid - The ID or GUID of the record.
     */
    getRecord(pIDOrGuid: string | number): Promise<any>;
    getGUIDField(): any;
    getIDField(): any;
    getDeletedField(): any;
    /**
     * Get a record by its ID or GUID.
     *
     * @param {string|number} pGuid - The ID or GUID of the record.
     * @param {boolean} [pIncludeDeleted] - When true, also match soft-deleted records (the explicit
     *                                      Deleted filter suppresses the automatic `Deleted = 0`).
     */
    getRecordByGUID(pGuid: string | number, pIncludeDeleted?: boolean): Promise<any>;
    /**
     * The templates that getFieldFilterClauses() gives the filters for the records of another table. They do not take the schema.
     *
     * @return {Array<Record<string, any>>}
     */
    getStandardFilterTemplates(): Array<Record<string, any>>;
    /**
     * The filters that are on, for pict, which evaluates the templates in them before it asks the server. What came with a link goes out as it was
     * there, and is not evaluated: see requestText().
     *
     * For an app with RecordSetEscapeText, a { is sent encoded in every text that no filter of the app's configuration has. Somebody typed that
     * text, or the app's code added the filter. Nothing here can tell these apart.
     *
     * @param {Array<Record<string, any>>} pClauses - The filters that are on.
     * @return {Array<Record<string, any>>} The filters for pict.
     */
    _encodeForeignTemplates(pClauses: Array<Record<string, any>>): Array<Record<string, any>>;
    _prepareFilterState(pEntity: any, pOptions: any, pFilterExperienceResultAddress?: string): any[];
    /**
     * Derive the Lite `ExtraColumns` for a list fetch from the manifest's displayed
     * columns. Lite already returns the ID-prefixed, GUID-prefixed, CreatingIDUser and
     * UpdateDate fields plus a computed Value, so we only request the remaining scalar
     * display columns — and only ones that are real, non-blob schema columns. Returns
     * [] (caller then does a safe full fetch) if the manifest columns or schema are
     * unavailable.
     * @param {string} pEntity - The entity being listed.
     * @param {Record<string, any>} pOptions - The list options (carries RecordSetConfiguration).
     * @return {Array<string>} The ExtraColumns to request.
     */
    _deriveLiteExtraColumns(pEntity: string, pOptions: Record<string, any>): Array<string>;
    /**
     * Read records from the provider.
     *
     * @param {RecordSetFilter} pOptions - Options for the read operation.
     */
    getRecordSetCount(pOptions: RecordSetFilter): Promise<any>;
    _RecordSetCountCache: {
        Key: string;
        Count: any;
    } | {
        Key: string;
        Count: any;
    };
    /**
     * Create a new record.
     *
     * @param {Record<string, any>} pRecord - The record to create.
     * @return {Promise<any>} The API's answer. Rejects when there is none, and with RecordSetRejectRefusedWrites also for a refusal.
     */
    createRecord(pRecord: Record<string, any>): Promise<any>;
    /**
     * Update a record.
     *
     * @param {Record<string, any>} pRecord - The record to update.
     * @return {Promise<any>} The API's answer. Rejects when there is none, and with RecordSetRejectRefusedWrites also for a refusal.
     */
    updateRecord(pRecord: Record<string, any>): Promise<any>;
    /**
     * Delete a record.
     *
     * @param {Record<string, any>} pRecord - The record to delete.
     * @return {Promise<any>} The API's answer. Rejects when there is none, and with RecordSetRejectRefusedWrites also for a refusal.
     */
    deleteRecord(pRecord: Record<string, any>): Promise<any>;
    /**
     * Read a record.
     *
     * @param {string|number} pIDOrGuid - The ID or GUID of the record.
     */
    readRecord(pIDOrGuid: string | number): Promise<any>;
    /**
     * Clone a record.
     *
     * @param {Record<string, any>} pRecord - The record to clone.
     */
    cloneRecord(pRecord: Record<string, any>): Promise<any>;
    /**
     * The "list entry" display template for an entity — how one of its records should read as a single line
     * in a picker option / selected chip. Returns a pict template string (rendered against the raw record by
     * the picker's TextTemplate), or null to fall back to a single display field.
     *
     * This is deliberately a small, overridable seam: today it hard-knows `User` (whose name lives across
     * NameFull / NameFirst+NameLast and needs an Email/LoginID disambiguator), but the intent is that this
     * eventually reads a per-entity template off the Stricture schema instead of branching here.
     *
     * @param {string} pEntityName - The entity (e.g. 'User').
     * @return {string|null}
     */
    getEntityListEntryTemplate(pEntityName: string): string | null;
    _entityListEntryTemplatesRegistered: boolean;
    /**
     * @param {string} pSchemaField - The schema field name.
     * @param {Record<string, any>} pColumn - The full column definition from the schema.
     * @param {Record<string, any>} [pMeadowSchemaField] - The meadow schema field definition.
     */
    getFieldFilterClauses(pSchemaField: string, pColumn: Record<string, any>, pMeadowSchemaField?: Record<string, any>): any;
    /**
     * @param {string} pEntity - The schema field name.
     * @return {string} - The human-readable name for the entity.
     */
    _getHumanReadableEntityName(pEntity: string): string;
    /**
     * @param {string} pSchemaField - The schema field name.
     * @return {string} - The human-readable name for the schema field.
     */
    getHumanReadableFieldName(pSchemaField: string): string;
    /**
     * Load the entity schema (and derive the filter schema from it) exactly once,
     * sharing a single in-flight network round-trip across every caller.
     *
     * The `<Entity>/Schema` fetch used to run inline in `onInitializeAsync`,
     * blocking each provider's init callback; against the serial provider-init
     * queue that turned N record sets into N back-to-back round-trips at startup.
     * The fetch is now deferred and pulled in on demand by `getRecordSchema()`.
     * Caching the promise here guarantees the deferred background load and any
     * on-demand call never double-fetch — nor double-run the append-only
     * `initializeFilterSchema()`. A manifest can still hand the schema over up
     * front via `options.ProvidedSchema` (resolves synchronously, no round-trip).
     * Resolves with the schema (or null when the endpoint does not support a
     * Schema capability); a failed/unsupported load clears the cached handle so a
     * later attempt can retry.
     *
     * @return {Promise<Record<string, any> | null>} the loaded entity schema
     */
    _ensureEntitySchemaAsync(): Promise<Record<string, any> | null>;
    /**
     * Backwards-compatible callback wrapper around {@link _ensureEntitySchemaAsync}.
     * @param {(error?: Error) => void} fCallback - The callback function.
     */
    initializeEntitySchema(fCallback: (error?: Error) => void): void;
    initializeFilterSchema(): void;
}
declare namespace MeadowEndpointsRecordSetProvider {
    export { RecordSetFilter, RecordSetResult };
}
import libRecordSetProviderBase = require("./RecordSet-RecordProvider-Base.js");
type RecordSetFilter = import("./RecordSet-RecordProvider-Base.js").RecordSetFilter;
type RecordSetResult = import("./RecordSet-RecordProvider-Base.js").RecordSetResult;
//# sourceMappingURL=RecordSet-RecordProvider-MeadowEndpoints.d.ts.map