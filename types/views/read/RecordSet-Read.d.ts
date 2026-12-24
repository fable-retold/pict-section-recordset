export = viewRecordSetRead;
declare class viewRecordSetRead extends libPictRecordSetRecordView {
    layoutType: string;
    action: string;
    tabs: any[];
    RecordSet: any;
    providerHash: any;
    activeTab: any;
    mouseHandler: (event: any) => void;
    manifest: any;
    defaultManifest: {
        Form: string;
        Scope: string;
        Descriptors: {};
        Sections: {
            Name: string;
            Hash: string;
            Solvers: any[];
            ShowTitle: boolean;
            Groups: {
                Name: string;
                Hash: string;
                Rows: any[];
                RecordSetSolvers: any[];
                ShowTitle: boolean;
            }[];
        }[];
    };
    GUID: any;
    _openings: number;
    initializeDragListener(): void;
    onAfterRender(pRenderable: any): boolean;
    handleRecordSetReadRoute(pRoutePayload: any): true | Promise<boolean>;
    viewingDeletedRecord: boolean;
    _activeReadRecordSet: any;
    _activeReadGUIDRecord: any;
    /**
     * The deleted-record read route (`/PSRS/:RecordSet/ViewDeleted/:GUIDRecord`): identical to the
     * View route except the record lookup explicitly includes soft-deleted rows (a normal View of a
     * deleted record finds nothing — delete tracking filters it out — and renders broken). The flag
     * also rides the read data as ViewingDeletedRecord, which drives the deleted banner.
     */
    handleRecordSetReadDeletedRoute(pRoutePayload: any): true | Promise<boolean>;
    handleRecordSetEditRoute(pRoutePayload: any): true | Promise<boolean>;
    /**
     * The tabbed read route (`/PSRS/:RecordSet/View/:GUIDRecord/:Tab`): the read view's own tab clicks navigate
     * here (via navigateTab) so the active tab is a real URL. When the requested record is already on screen this
     * is a DOM-only setTab (no reload); a cold deep-link renders the record and lands on the requested tab (stashed
     * in _pendingReadTab, consumed by the first paint). The base View route without a tab still works unchanged.
     */
    handleRecordSetReadTabRoute(pRoutePayload: any): true | Promise<void> | Promise<boolean>;
    _pendingReadTab: any;
    cancel(): Promise<void>;
    save(): Promise<void>;
    edit(): Promise<void>;
    /**
     * Delete the record being viewed. Basic path: confirm via the host modal, delete, and return to the
     * list. When the recordset opts into advanced delete (`RecordSetAdvancedDelete`), the modal also offers
     * "Reassign & delete", which hands off to the Bulk Delete screen preselected to this one record — so the
     * relationship-remapping UI (replacement picker) is reused rather than duplicated here.
     * @return {Promise<void>}
     */
    deleteRecord(): Promise<void>;
    /**
     * Delete the record through the provider and return to the list (toasting the outcome).
     * @param {Record<string, any>} pRecord @param {any} pProvider @return {Promise<void>}
     */
    _performDelete(pRecord: Record<string, any>, pProvider: any): Promise<void>;
    /**
     * Build the record audit header state — the first-class activity line plus the data the
     * Details modal renders. Identity (ID/GUID) and the create/update/delete stamps are read
     * straight off the fetched record; the acting-user names resolve lazily via {~E:User^…~}
     * in the templates (cachetrax-cached), so nothing is pre-resolved here. Stored at
     * AppData.PRSP_RecordAudit for the templates to consume.
     *
     * @param {Record<string, any>} pRecord - The fetched record.
     */
    _prepareRecordAuditState(pRecord: Record<string, any>): void;
    /**
     * Compute a human-friendly display name for a record using an opinionated heuristic: first +
     * last name, then a single descriptive field (FullName, Name, Title, …), else ''. Callers fall
     * back to the GUID. Lets the page title read "Krishna Pavia Tester" instead of a raw GUID.
     * @param {Record<string, any>} pRecord
     * @return {string}
     */
    _computeDisplayName(pRecord: Record<string, any>): string;
    /**
     * Whether an audit date value is present and meaningful (guards null/empty and the Meadow
     * "0000-00-00" zero-date sentinel).
     * @param {any} pValue
     * @return {boolean}
     */
    _validAuditDate(pValue: any): boolean;
    /**
     * Toggle the anchored identity + audit popover open or closed. The content is rendered inline
     * with the record (so the {~E:User^…~} names resolve during the read render); this just flips
     * its visibility — no overlay.
     */
    toggleRecordAudit(): void;
    /**
     * Bind the one-time document handlers that dismiss the audit popover on an outside click or
     * Escape. Browser-level events with no inline-handler equivalent — bound once and guarded so
     * re-renders don't stack listeners.
     */
    _bindAuditDismiss(): void;
    _auditDismissBound: boolean;
    /**
     * Copy a record value (ID or GUID) to the clipboard from the audit popover, with a toast.
     * @param {string} pValue
     */
    copyValue(pValue: string): void;
    /**
     * Remove identity + audit descriptors from a (cloned) manifest so they don't render inline
     * in the record body — they live behind the audit header's Details modal instead. Also
     * prunes any section left with no descriptors (e.g. an emptied "Audit Trail" section). The
     * entity's own ID/GUID field names are suppressed alongside the shared audit fields.
     * @param {Record<string, any>} pManifest - The cloned manifest to mutate.
     */
    _suppressAuditDescriptors(pManifest: Record<string, any>): void;
    onBeforeRenderRead(pRecordReadData: any): any;
    formatDisplayData(pRecordListData: any): any;
    onBeforeEdit(): Promise<void>;
    onBeforeSave(): Promise<void>;
    onBeforeView(): Promise<void>;
    onBeforeTabChange(): Promise<void>;
    /**
     * The Basic and Tab pages have the page's data in a comment, for whoever looks into the page. A text in it, such as the GUID in the
     * address, could end the comment, and what comes after it would be on the page. So it is written in a way that cannot. With
     * RecordSetEscapeText, the pages go without the comment.
     */
    _secureDataComment(): void;
    /**
     * The address the user is at, as the router has it: a match with the address's `data`.
     *
     * @return {any}
     */
    _currentAddress(): any;
    /**
     * Whether the user has gone on while a record was being read: opened this page again, or left the address it was opened at
     * for one that is not this record's. An app can open the page at an address of its own.
     *
     * @param {number} pOpening - Which opening of the page is asking.
     * @param {any} pOpenedAt - The address it was opened at, from _currentAddress().
     * @param {string} pRecordSet
     * @param {string} pRecordGUID
     * @return {boolean}
     */
    _hasMovedOn(pOpening: number, pOpenedAt: any, pRecordSet: string, pRecordGUID: string): boolean;
    renderRead(pRecordConfiguration: any, pProviderHash: any, pRecordGUID: any): Promise<boolean>;
    /**
     * Switch tabs via a STABLE ROUTE (`#/PSRS/<RecordSet>/View/<GUIDRecord>/<tab>`) so the active tab lives in the
     * URL — deep-linkable, bookmarkable, browser back/forward — instead of a URL-less DOM toggle. The tab buttons
     * call this; the `:Tab` route (handleRecordSetReadTabRoute) applies it in place (setTab is DOM-only, so an
     * already-open record just switches tabs, no reload). Falls back to a direct setTab when the record identity
     * or window isn't available (e.g. a host that hasn't wired routing).
     * @param {string} t - the tab Hash
     */
    navigateTab(t: string): true | Promise<void>;
    setTab(t: any): Promise<void>;
    _buildDefaultManifest(recordSet: any): Promise<{
        Form: string;
        Scope: string;
        Descriptors: {};
        Sections: {
            Name: string;
            Hash: string;
            Solvers: any[];
            ShowTitle: boolean;
            Groups: {
                Name: string;
                Hash: string;
                Rows: any[];
                RecordSetSolvers: any[];
                ShowTitle: boolean;
            }[];
        }[];
    }>;
    _generateManifestTemplate(config: any, section: any, specificManifest: any, setBaseManifest: any, action: string, defaultManifest: any): string;
    _structureTabs(config: any, record: any): Promise<{
        Type: string;
        RecordSet: any;
        Title: any;
        Hash: string;
        Template: string;
        TabTemplate: string;
        render: () => void;
    }[] | {
        Type: string;
        Hash: string;
        Title: any;
        Template: string;
        TabTemplate: string;
        render: () => void;
    }[]>;
}
declare namespace viewRecordSetRead {
    export { _DEFAULT_CONFIGURATION__Read as default_configuration };
}
import libPictRecordSetRecordView = require("../RecordSet-RecordBaseView.js");
/** @type {Record<string, any>} */
declare const _DEFAULT_CONFIGURATION__Read: Record<string, any>;
//# sourceMappingURL=RecordSet-Read.d.ts.map