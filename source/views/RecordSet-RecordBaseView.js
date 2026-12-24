const libPictView = require('pict-view');

const { isOptedIn } = require('../RecordSet-Options.js');

/** @type {Record<string, any>} */
const _DEFAULT_CONFIGURATION_Base_View = (
{
	ViewIdentifier: 'PRSP-RecordSet-View-Base',

	DefaultRenderable: 'PRSP_Base_Recordset',
	DefaultDestinationAddress: '#PictRecordSetContainer',
	DefaultTemplateRecordAddress: false,

	// If this is set to true, when the App initializes this will.
	// While the App initializes, initialize will be called.
	AutoInitialize: false,
	AutoInitializeOrdinal: 0,

	// If this is set to true, when the App autorenders (on load) this will.
	// After the App initializes, render will be called.
	AutoRender: false,
	AutoRenderOrdinal: 0,

	AutoSolveWithApp: false,
	AutoSolveOrdinal: 0,

	CSS: false,
	CSSPriority: 500,

	Templates:
		[
			{
			Hash: 'PRSP-Base-View-Template',
			Template: /*html*/`
<!-- DefaultPackage pict view template: [PRSP-Base-View-Template] -->
<!--
	If this is being rendered, the RecordSet view has not taken control of its render function.
	While the view may not need custom templating it is strongly encouraged to still override 
	the template and put informative messaging into an HTML comment.

Record JSON:
\`\`\`json
{~PRSP-Comment:DataJson:Record~}
\`\`\`
-->
<!-- DefaultPackage end view template:  [PRSP-Base-View-Template] -->
		`
			}
		],

		Renderables:
		[
			{
				RenderableHash: 'PRSP_Base_Recordset',
				TemplateHash: 'PRSP-Base-View-Template',
				DestinationAddress: '#PictRecordSetContainer',
				RenderMethod: 'replace'
			}
		],

	Manifests: {}
});

class viewPictSectionRecordSetViewBase extends libPictView
{
	constructor(pFable, pOptions, pServiceHash)
	{
		let tmpOptions = Object.assign({}, _DEFAULT_CONFIGURATION_Base_View, pOptions);
		super(pFable, tmpOptions, pServiceHash);
		/** @type {import('pict') & {
		 *   log: any,
		 *   instantiateServiceProviderWithoutRegistration: (hash: String) => any,
		 *   instantiateServiceProviderIfNotExists: (hash: string) => any,
		 *   TransactionTracking: import('pict/types/source/services/Fable-Service-TransactionTracking'),
		 *   PictSectionRecordSet: InstanceType<import('../Pict-Section-RecordSet.js')>,
		 * }} */
		this.pict;
	}

	addRoutes(pPictRouter)
	{
		this.pict.log.trace(`View [${this.options.ViewIdentifier}]::[${this.Hash}] addRoutes called.`);
		return true;
	}

	/**
	 * Say in an error toast that a write was not done, and why. Only for a record set with RecordSetRejectRefusedWrites.
	 *
	 * @param {string} pRecordSet - The record set the write was for.
	 * @param {string} pWhat - What was not done, e.g. 'Could not save the record'.
	 * @param {any} pError - What the provider rejected with; its message is the reason.
	 * @return {boolean} False when the record set does not have the option.
	 */
	_toastWriteFailure(pRecordSet, pWhat, pError)
	{
		if (!isOptedIn(this.pict, 'RecordSetRejectRefusedWrites', pRecordSet))
		{
			return false;
		}
		this._toastFailure(pRecordSet, pWhat, pError);
		return true;
	}

	/**
	 * Say in the log and, with the modal view, in a toast what did not work and why.
	 *
	 * @param {string} pRecordSet - The record set.
	 * @param {string} pWhat - What did not work, e.g. 'Could not save the record'.
	 * @param {any} pError - Its message is the reason.
	 */
	_toastFailure(pRecordSet, pWhat, pError)
	{
		const tmpMessage = `${ pWhat }: ${ pError?.message || pError }`;
		this.pict.log.error(`RecordSet [${ pRecordSet }]: ${ tmpMessage }`, pError);
		const tmpModal = this.pict.views['Pict-Section-Modal'];
		if (tmpModal && typeof tmpModal.toast === 'function')
		{
			// Up long enough to read it. The reason comes from the API, which can repeat what was sent: that is text, also in an app whose
			// toasts take HTML.
			tmpModal.toast(tmpMessage, Object.assign({ type: 'error', duration: Math.max(6000, tmpMessage.length * 60) }, isOptedIn(this.pict, 'RecordSetEscapeText') ? { allowHTML: false } : {}));
		}
	}

	/**
	 * The form section shows a JSON column with pict-section-objecteditor, which writes the keys in it into the scripts of its buttons. A
	 * key with a quote ends such a script, and what follows it runs. For an app with RecordSetEscapeText the buttons take the key from
	 * the row they are in. Called when the form is on the page.
	 */
	_secureObjectEditors()
	{
		if (!isOptedIn(this.pict, 'RecordSetEscapeText'))
		{
			return;
		}
		const tmpPath = `this.closest('[data-path]').getAttribute('data-path')`;
		for (const tmpHash of Object.keys(this.pict.views).filter((pHash) => pHash.startsWith('Pict-Input-ObjectEditor-')))
		{
			const tmpView = this.pict.views[tmpHash];
			const tmpTemplates = tmpView.options?.MacroTemplates?.Node || {};
			const tmpOwnTemplates = Object.fromEntries(Object.entries(tmpTemplates).map(([ pKey, pTemplate ]) =>
				[ pKey, String(pTemplate).split(`'{~D:Record.EscapedPath~}'`).join(tmpPath).split(`'{~D:Record.EscapedArrayPath~}'`).join(`${ tmpPath }.replace(/\\[\\d+\\]$/, '')`) ]));
			if (Object.keys(tmpTemplates).some((pKey) => tmpTemplates[pKey] !== tmpOwnTemplates[pKey]))
			{
				tmpView.options.MacroTemplates = Object.assign({}, tmpView.options.MacroTemplates, { Node: tmpOwnTemplates });
				tmpView.marshalToView();
			}
			// Now the key may only be left in the attribute of the row that the buttons take it from.
			if (Object.values(tmpOwnTemplates).some((pTemplate) => /Escaped(Array)?Path/.test(pTemplate.replace(/data-path="[^"]*"/g, ''))))
			{
				this.pict.log.warn(`[PRSP] The JSON editor [${ tmpHash }] has the key of a row in a place that this version does not know. If that is a script, a key with a quote in it can end it. Is there a newer pict-section-recordset?`);
			}
		}
	}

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
	delegateToCustomView(pAction, pProviderConfiguration, pRoutePayload)
	{
		const tmpCustomViews = pProviderConfiguration && pProviderConfiguration.RecordSetCustomViews;
		const tmpViewHash = tmpCustomViews && tmpCustomViews[pAction];
		if (!tmpViewHash || !this.pict.views[tmpViewHash])
		{
			if (tmpViewHash && !this.pict.views[tmpViewHash])
			{
				this.pict.log.warn(`RecordSet [${pProviderConfiguration && pProviderConfiguration.RecordSet}] configures a custom ${pAction} view [${tmpViewHash}] but no such view is registered; falling back to the built-in screen.`);
			}
			return false;
		}
		const tmpContext =
		{
			Action: pAction,
			RecordSet: (pRoutePayload && pRoutePayload.data && pRoutePayload.data.RecordSet) || (pProviderConfiguration && pProviderConfiguration.RecordSet) || '',
			GUIDRecord: (pRoutePayload && pRoutePayload.data && pRoutePayload.data.GUIDRecord) || '',
			RoutePayload: pRoutePayload || null,
		};
		this.pict.AppData.PictRecordSetCustomView = tmpContext;
		const tmpView = this.pict.views[tmpViewHash];
		if (typeof tmpView.onRecordSetCustomView === 'function')
		{
			tmpView.onRecordSetCustomView(tmpContext);
		}
		else
		{
			tmpView.render();
		}
		return true;
	}
}

module.exports = viewPictSectionRecordSetViewBase;

module.exports.default_configuration = _DEFAULT_CONFIGURATION_Base_View;
