export = RecordSetMetacontroller;
declare class RecordSetMetacontroller extends libFableServiceProviderBase {
    constructor(pFable: any, pOptions: any, pServiceHash: any);
    /** @type {import('pict') & { PictSectionRecordSet: any, addAndInstantiateSingletonService: (hash: string, options: any, prototype: any) => any, newManyfest: (rec: any) => any }} */
    fable: import("pict") & {
        PictSectionRecordSet: any;
        addAndInstantiateSingletonService: (hash: string, options: any, prototype: any) => any;
        newManyfest: (rec: any) => any;
    };
    pict: import("pict") & {
        PictSectionRecordSet: any;
        addAndInstantiateSingletonService: (hash: string, options: any, prototype: any) => any;
        newManyfest: (rec: any) => any;
    };
    /** @type {any} */
    options: any;
    childViews: {
        list: any;
        create: any;
        read: any;
        dashboard: any;
    };
    /** @type {Record<string, import('pict-provider')>} */
    recordSetProviders: Record<string, import("pict-provider")>;
    /** @type {Record<string, Record<string, any>>} */
    recordSetProviderConfigurations: Record<string, Record<string, any>>;
    /** @type {WeakSet<Record<string, any>>} */
    _ConfigurationsFromAddresses: WeakSet<Record<string, any>>;
    /** @type {Record<string, Record<string, any>>} */
    dashboardConfigurations: Record<string, Record<string, any>>;
    /** @type {Array<(pCapability: string) => Promise<boolean>>} */
    sessionProviders: Array<(pCapability: string) => Promise<boolean>>;
    /** @type {Record<string, Record<string, any>>} */
    manifestDefinitions: Record<string, Record<string, any>>;
    /** @type {Record<string, import('manyfest')>} */
    manifests: Record<string, import("manyfest")>;
    has_initialized: boolean;
    /**
     * @param {string} pRecordSet - The RecordSet name to get the configuration for.
     *
     * @return {Record<string, any>} - The registered configuration for the RecordSet
     */
    getRecordSetConfiguration(pRecordSet: string): Record<string, any>;
    /**
     * Resolve a column name to the record-set it references, so a form can mount an entity Picker and the
     * read view can resolve the name. Two sources, in order:
     *
     *   1. The record-set config's explicit `ForeignKeyEntities` map ({ ColumnName: EntityName }). This is
     *      how non-conventional references are declared — prefixed/suffixed columns (ParentIDSample,
     *      ItemIDTestSpecificationSet, LinkedIDUser, IDMaterialParent, …) and any override. Mapping a
     *      column to a falsy value explicitly opts it OUT (keeps it a plain input).
     *   2. The plain `ID<Entity>` convention — a column named exactly `ID` + an entity that is a
     *      registered record-set (IDOrganization → Organization). No prefix heuristics; anything that
     *      isn't a clean `ID<Entity>` must be declared in the map above.
     *
     * Returns false for the row's own id, IDCustomer, non-references, and references this app doesn't
     * manage as a record-set (which then stay plain inputs).
     *
     * @param {string} pFieldName - the schema column name.
     * @param {Record<string, any>} [pRecordSetConfiguration] - the owning record-set's configuration.
     * @param {string} [pOwnIDField] - the row's own id field, excluded (e.g. 'IDTestSpecification').
     * @return {string|false} the referenced record-set name, or false.
     */
    resolveForeignEntity(pFieldName: string, pRecordSetConfiguration?: Record<string, any>, pOwnIDField?: string): string | false;
    /**
     * @param {Record<string, any>} pRecordSetConfiguration - The RecordSet configuration to load.
     */
    loadRecordSetConfiguration(pRecordSetConfiguration: Record<string, any>): boolean;
    /**
     * @param {Array<Record<string, any>>} pRecordSetConfigurationArray - An array of RecordSet configurations to load.
     */
    loadRecordSetConfigurationArray(pRecordSetConfigurationArray: Array<Record<string, any>>): boolean;
    /**
     * @param {Record<string, any> | string} pRecordSet - The RecordSet configuration or hash to load dynamically.
     * @param {string} [pEntity] - (optional) The Entity type to use (defaults to the RecordSet name if not provided).
     * @param {string} [pDefaultFilter] - (optional) The default filter to use.
     */
    loadRecordSetDynamically(pRecordSet: Record<string, any> | string, pEntity?: string, pDefaultFilter?: string): any;
    /**
     * @param {Record<string, any>} pRoutePayload - The route payload containing the RecordSet and optional Entity and DefaultFilter.
     */
    handleLoadDynamicRecordSetRoute(pRoutePayload: Record<string, any>): any;
    /**
     * @param {import('pict-router')} pPictRouter - The Pict Router to add the routes to.
     */
    addRoutes(pPictRouter: any): boolean;
    /**
     * @param {string} pCapability - The capability to check for.
     */
    checkSession(pCapability: string): Promise<boolean>;
    /**
     * @param {string} pNameTemplate - The name template for the record link.
     * @param {string} pURLTemplate - The URL template for the record link.
     * @param {boolean} pDefault - Whether this is a default link template.
     *
     * @return {Record<string, any>} - The link template object that was added.
     */
    addRecordLinkTemplate(pNameTemplate: string, pURLTemplate: string, pDefault: boolean): Record<string, any>;
    /**
     * Reassociation-on-delete: repoint every relationship that references `pFromID` in `pRecordSet` so it
     * references `pToID` instead — both many-to-many joins (via the AssociationManager) and one-to-many
     * dependent children (via the DependentManager). Returns per-relationship results plus an aggregate
     * `failed` count. The CALLER must not delete `pFromID` unless `failed === 0`: there are no DB
     * transactions, so deleting before a clean repoint would orphan the children/joins we just moved.
     *
     * @param {string} pRecordSet
     * @param {string|number} pFromID - the record being deleted (its relationships move away).
     * @param {string|number} pToID - the replacement record the relationships move to.
     * @return {Promise<{ associations: Array<Record<string, any>>, dependents: Array<Record<string, any>>, repointed: number, deletedDuplicate: number, failed: number, selfRepoint: boolean }>}
     */
    repointRecordRelationships(pRecordSet: string, pFromID: string | number, pToID: string | number): Promise<{
        associations: Array<Record<string, any>>;
        dependents: Array<Record<string, any>>;
        repointed: number;
        deletedDuplicate: number;
        failed: number;
        selfRepoint: boolean;
    }>;
    initialize(): true | this;
    getManifest(pScope: any): import("manyfest");
    /**
     * Resolve the field-decoration policy for one entity into the two flags the picker widget consumes.
     *
     * Policy shape (this.options.FieldDecoration, overridable via fable.settings.FieldDecoration):
     *   {
     *     Global: false,                                  // decorate every entity picker
     *     Entities: { Organization: true, Contract: { IgnoreFields: [ 'IDVendor' ] }, Foo: false },
     *     IgnoreFields: [ 'IDCustomer' ]                  // hidden on every decorated picker (business noise)
     *   }
     * An entity value of `true` opts it in, `false` opts it out (even when Global is on), and an object opts
     * it in and contributes its own IgnoreFields. The picker widget already hides the audit / value / text
     * columns itself; here we add the policy's IgnoreFields, the entity's IgnoreFields, and GUID<Entity>
     * (the picker does not auto-hide the GUID column).
     *
     * @param {string} pEntity - The entity the picker searches (e.g. 'Organization').
     * @return {{ Enabled: boolean, IgnoreFields: Array<string> }}
     */
    resolveFieldDecoration(pEntity: string): {
        Enabled: boolean;
        IgnoreFields: Array<string>;
    };
    /**
     * Stamp the resolved field-decoration flags onto a picker config, in place. The single call every
     * picker-creation site in this module uses so the policy is applied identically everywhere.
     *
     * @param {Record<string, any>} pConfig - A picker config (createPicker / createEntityPicker).
     * @param {string} pEntity - The entity the picker searches.
     * @return {Record<string, any>} The same config, decorated when the entity is opted in.
     */
    applyFieldDecoration(pConfig: Record<string, any>, pEntity: string): Record<string, any>;
    /**
     * Have an entity picker show what a record says as text, for an app with RecordSetEscapeText. Every config that this module makes
     * for one goes through here.
     *
     * pict-section-picker escapes the name of an option itself, and draws the chips next to it as markup: its tags, and the columns a
     * person pins with the button that FieldDecoration adds. So it gets options whose tags are escaped already, and with them a copy
     * of the record to take those columns from.
     *
     * @param {Record<string, any>} pConfig - A config for createEntityPicker, complete.
     * @return {Record<string, any>} The same config.
     */
    applyRecordText(pConfig: Record<string, any>): Record<string, any>;
    /**
     * Register a manifest at runtime, after initialization. This is the
     * equivalent of adding a manifest to `fable.settings.Manifests` before
     * init, but callable after the fact.
     *
     * @param {Record<string, any>} pManifest - The manifest to register. Must have `Scope` and `Descriptors`.
     */
    addManifest(pManifest: Record<string, any>): void;
    /**
     * @param {Record<string, any>} pManifest - The manifest to generate table cells for.
     */
    generateManifestTableCells(pManifest: Record<string, any>): void;
}
declare namespace RecordSetMetacontroller {
    export { _DEFAULT_CONFIGURATION as default_configuration };
}
import libFableServiceProviderBase = require("fable-serviceproviderbase");
/** @type {Record<string, any>} */
declare const _DEFAULT_CONFIGURATION: Record<string, any>;
//# sourceMappingURL=RecordsSet-MetaController.d.ts.map