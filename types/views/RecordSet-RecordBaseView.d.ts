export = viewPictSectionRecordSetViewBase;
declare class viewPictSectionRecordSetViewBase extends libPictView {
    constructor(pFable: any, pOptions: any, pServiceHash: any);
    /** @type {import('pict') & {
     *   log: any,
     *   instantiateServiceProviderWithoutRegistration: (hash: String) => any,
     *   instantiateServiceProviderIfNotExists: (hash: string) => any,
     *   TransactionTracking: import('pict/types/source/services/Fable-Service-TransactionTracking'),
     *   PictSectionRecordSet: InstanceType<import('../Pict-Section-RecordSet.js')>,
     * }} */
    pict: import("pict") & {
        log: any;
        instantiateServiceProviderWithoutRegistration: (hash: string) => any;
        instantiateServiceProviderIfNotExists: (hash: string) => any;
        TransactionTracking: import("pict/types/source/services/Fable-Service-TransactionTracking");
        PictSectionRecordSet: InstanceType<{
            new (pFable: any, pOptions: any, pServiceHash: any): import("../services/RecordsSet-MetaController.js");
            default_configuration: Record<string, any>;
            isFableService: boolean;
            CoreServiceProviderBase: typeof import("fable-serviceproviderbase");
            PictRecordSetApplication: typeof import("../application/Pict-Application-RecordSet.js");
            RecordSetProviderBase: typeof import("../providers/RecordSet-RecordProvider-Base.js");
            RecordSetProviderMeadowEndpoints: typeof import("../providers/RecordSet-RecordProvider-MeadowEndpoints.js");
            ColumnDataProvider: typeof import("../providers/Column-Data-Provider.js");
            AssociationManager: typeof import("../providers/RecordSet-AssociationManager.js");
            DependentManager: typeof import("../providers/RecordSet-DependentManager.js");
            CardManager: typeof import("../providers/RecordSet-CardManager.js");
            AssociationEditorView: typeof import("./associate/RecordSet-AssociationEditor.js");
            AssociateBulkView: typeof import("./associate/RecordSet-AssociateBulk.js");
            AssociateMatrixView: typeof import("./associate/RecordSet-AssociateMatrix.js");
            AssociateUnlinkView: typeof import("./associate/RecordSet-AssociateUnlink.js");
            BulkDeleteView: typeof import("./delete/RecordSet-BulkDelete.js");
        }>;
    };
    addRoutes(pPictRouter: any): boolean;
    /**
     * Say in an error toast that a write was not done, and why. Only for a record set with RecordSetRejectRefusedWrites.
     *
     * @param {string} pRecordSet - The record set the write was for.
     * @param {string} pWhat - What was not done, e.g. 'Could not save the record'.
     * @param {any} pError - What the provider rejected with; its message is the reason.
     * @return {boolean} False when the record set does not have the option.
     */
    _toastWriteFailure(pRecordSet: string, pWhat: string, pError: any): boolean;
    /**
     * Say in the log and, with the modal view, in a toast what did not work and why.
     *
     * @param {string} pRecordSet - The record set.
     * @param {string} pWhat - What did not work, e.g. 'Could not save the record'.
     * @param {any} pError - Its message is the reason.
     */
    _toastFailure(pRecordSet: string, pWhat: string, pError: any): void;
    /**
     * The form section shows a JSON column with pict-section-objecteditor, which writes the keys in it into the scripts of its buttons. A
     * key with a quote ends such a script, and what follows it runs. For an app with RecordSetEscapeText the buttons take the key from
     * the row they are in. Called when the form is on the page.
     */
    _secureObjectEditors(): void;
    /**
     * Custom-view override hook. A record set can replace the built-in List / View / Edit / Create
     * screen with an entirely custom pict view by setting `RecordSetConfiguration.RecordSetCustomViews`,
     * e.g. `{ View: 'MyViewHash', Edit: 'MyViewHash', Create: 'MyViewHash', List: 'MyViewHash' }`.
     *
     * When a route for `pAction` fires and a custom view is configured (and registered), the route
     * context is stashed at `AppData.PictRecordSetCustomView` = `{ Action, RecordSet, GUIDRecord }` and
     * the custom view is driven: its `onRecordSetCustomView(context)` is called if present, else it is
     * `render()`ed. Returns true when it handled the route (the caller must then return without
     * rendering the generic screen); false to fall through to the built-in rendering.
     *
     * @param {string} pAction - 'List' | 'View' | 'Edit' | 'Create'
     * @param {Record<string, any>} pProviderConfiguration
     * @param {Record<string, any>} [pRoutePayload]
     * @return {boolean}
     */
    delegateToCustomView(pAction: string, pProviderConfiguration: Record<string, any>, pRoutePayload?: Record<string, any>): boolean;
}
declare namespace viewPictSectionRecordSetViewBase {
    export { _DEFAULT_CONFIGURATION_Base_View as default_configuration };
}
import libPictView = require("pict-view");
/** @type {Record<string, any>} */
declare const _DEFAULT_CONFIGURATION_Base_View: Record<string, any>;
//# sourceMappingURL=RecordSet-RecordBaseView.d.ts.map