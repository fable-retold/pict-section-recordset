export = PictRecordSetRouter;
declare class PictRecordSetRouter extends libPictProvider {
    constructor(pFable: any, pOptions: any, pServiceHash: any);
    /** @type {import('pict') & { PictSectionRecordSet: InstanceType<import('../Pict-Section-RecordSet.js')> }} */
    pict: import("pict") & {
        PictSectionRecordSet: InstanceType<{
            new (pFable: any, pOptions: any, pServiceHash: any): import("../services/RecordsSet-MetaController.js");
            default_configuration: Record<string, any>;
            isFableService: boolean;
            CoreServiceProviderBase: typeof import("fable-serviceproviderbase");
            PictRecordSetApplication: typeof import("../application/Pict-Application-RecordSet.js");
            RecordSetProviderBase: typeof import("./RecordSet-RecordProvider-Base.js");
            RecordSetProviderMeadowEndpoints: typeof import("./RecordSet-RecordProvider-MeadowEndpoints.js");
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
    pictRouter: any;
    addRoutes(pRouter: any): void;
    /**
     * Navigate to a given route (set the browser URL string, add to history, trigger router)
     *
     * @param {string} pRoute - The route to navigate to
     */
    navigate(pRoute: string): void;
}
declare namespace PictRecordSetRouter {
    export { _DEFAULT_PROVIDER_CONFIGURATION as default_configuration };
}
import libPictProvider = require("pict-provider");
/** @type {Record<string, any>} */
declare const _DEFAULT_PROVIDER_CONFIGURATION: Record<string, any>;
//# sourceMappingURL=RecordSet-Router.d.ts.map