const libPictView = require('pict-view');
const libFilterDistinctSelectedValueList = require('./filters/RecordSet-Filter-DistinctSelectedValueList.js');
const { isOptedIn, mapTexts, plainText, plainLabel, plainNumber, linkText, linkedText, originalText, requestText, filterViewHash, textsOf } = require('../RecordSet-Options.js');

/**
 * What a filter looks for, as opposed to what it is.
 * @type {Array<string>}
 */
const _FILTER_VALUES = [ 'Value', 'Values', 'StringArrayValue', 'SelectedValues', 'SearchInputValue', 'Options' ];

/**
 * The types of filter that look for a date, a number or a yes or no. The others look for a text, and that can be any text.
 */
const _FILTER_NUMBER_TYPES = /^((Internal|External)Join)?(Date|Numeric|Boolean)(Match|Range)$/;

/**
 * What pict-section-form notes in the PictForm of a filter when it draws the input. The first one is the place of the value, such as
 * "_ActiveFilterState[Book].FilterClauses[2].Value".
 */
const _FILTER_FORM_NOTES = [ 'InformaryDataAddress', 'GroupIndex', 'Row', 'InputIndex' ];

/**
 * That place, from the filter on: "Value", or "Values.Start".
 */
const _FILTER_VALUE_PLACE = new RegExp(`^(${ _FILTER_VALUES.join('|') })(\\.\\w+)*$`);

/**
 * What a filter in a link can only have from the app: templates, the input for its value, labels for its values, and the address that a
 * search goes to. The rest of these is what a page keeps for itself, which is never in a link that this module makes.
 *
 * A new setting belongs in here when it names a template, a view or an address, or switches something on. What is in none of these lists
 * is taken from the link, and only loses characters. FilterRenderType and CustomFilterViewHash name a view and are not in here: every view is
 * the app's or the module's, and a filter that the app's code adds would lose its view after a reload.
 */
const _FILTER_APP_SETTINGS = /Template$|^(PictForm|DataType|OptionLabels|URLPrefix|ViewContext|ClauseAddress|SearchResults|SearchResultsAppend|SearchResultsOffset|LoadMoreEnabled)$/;

/**
 * What a filter only says to a person. Its other texts are names, of a column for example.
 */
const _FILTER_LABELS = /(Label|DisplayName|Placeholder)$/;

/**
 * What names a table. It becomes a part of the address of a request, so that it could be one of another host.
 */
const _FILTER_TABLES = /Table$|^JoinEntity$/;

/**
 * The tags in a template that only shows columns of a record, such as "{~D:Record.Data.Name~} ({~D:Record.Data.City~})".
 */
const _FILTER_COLUMN_TAGS = /\{~(PRSP-Text:)?D:Record\.(Data\.)?\w+~\}/g;

/**
 * Whether an entry in a list of filters is one. The app's code can put a condition in there that was not met.
 *
 * @param {any} pClause - The entry.
 * @return {boolean}
 */
const isFilter = (pClause) => !!pClause && (typeof pClause === 'object');

/**
 * A setting of a filter as one text, to look for the same in another filter.
 *
 * @param {string} pKey - The setting.
 * @param {any} pValue - Its value.
 * @return {string} Empty for a value that cannot be written as JSON. No link has that.
 */
const settingText = (pKey, pValue) =>
{
	try
	{
		// The PictForm in an address has the notes of pict-section-form in it, and the one in the app's configuration has none.
		const tmpValue = ((pKey === 'PictForm') && pValue && (typeof pValue === 'object'))
			? Object.fromEntries(Object.entries(pValue).filter(([ pName ]) => !_FILTER_FORM_NOTES.includes(pName)))
			: pValue;
		return `${ pKey }: ${ JSON.stringify(tmpValue) }`;
	}
	catch
	{
		return '';
	}
};

/**
 * The theme custom properties the add-filter popover paints from. Copied onto it while it sits on
 * <body>, so it keeps the host's theme after leaving a scoped container. Same approach as
 * pict-section-picker's _THEME_TOKENS (PictView-Picker.js).
 * @type {Array<string>}
 */
const _ADD_FILTER_THEME_TOKENS =
[
	'--theme-color-brand-primary', '--theme-color-text-primary', '--theme-color-text-secondary',
	'--theme-color-text-muted', '--theme-color-border-default', '--theme-color-border-light',
	'--theme-color-background-panel', '--theme-color-background-tertiary',
];

/** @type {Record<string, any>} */
const _DEFAULT_CONFIGURATION_SUBSET_Filter =
{
	ViewIdentifier: 'PRSP-SUBSET-Filters',

	DefaultRenderable: 'PRSP_Renderable_Filters',
	DefaultDestinationAddress: '#PRSP_Filters_Container',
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

	CSS: /*css*/`
.prsp-filters { width: 100%; }
.prsp-filters *, .prsp-filters *::before, .prsp-filters *::after { box-sizing: border-box; }
.prsp-filters-bar { display: flex; align-items: center; gap: 0.5rem; margin: 0; }
.prsp-filters-search { position: relative; flex: 1 1 auto; display: flex; align-items: center; min-width: 0; }
.prsp-filters-search-ic { position: absolute; left: 0.75rem; display: inline-flex; align-items: center; color: var(--theme-color-text-muted, #6b7686); pointer-events: none; font-size: 0.95rem; }
.prsp-filters-input { width: 100%; font: inherit; font-size: 0.95rem; padding: 0.5rem 0.85rem 0.5rem 2.2rem;
	border: 1px solid var(--theme-color-border-default, #d7dce3); border-radius: 8px;
	background: var(--theme-color-background-primary, #fff); color: var(--theme-color-text-primary, #1f2733); }
.prsp-filters-input:focus { outline: none; border-color: var(--theme-color-brand-primary, #156dd1);
	box-shadow: 0 0 0 3px color-mix(in srgb, var(--theme-color-brand-primary, #156dd1) 16%, transparent); }
.prsp-filters-toggle { flex: 0 0 auto; display: inline-flex; align-items: center; gap: 0.4rem; font: inherit; cursor: pointer;
	padding: 0.45rem 0.7rem; border-radius: 8px; border: 1px solid var(--theme-color-border-default, #d7dce3);
	background: var(--theme-color-background-primary, #fff); color: var(--theme-color-text-secondary, #45505f); }
.prsp-filters-toggle:hover { border-color: var(--theme-color-brand-primary, #156dd1); }
.prsp-filters.has-filters .prsp-filters-toggle { border-color: var(--theme-color-brand-primary, #156dd1); color: var(--theme-color-brand-primary, #156dd1); }
.prsp-filters.drawer-open .prsp-filters-toggle { background: var(--theme-color-background-tertiary, #eceef2); }
.prsp-filters-toggle-ic { display: inline-flex; align-items: center; }
.prsp-filters-toggle-ic svg { width: 1.05em; height: 1.05em; display: block; }
.prsp-filters-toggle-count { display: none; align-items: center; justify-content: center; min-width: 1.3em; height: 1.3em;
	padding: 0 0.35em; border-radius: 999px; font-size: 0.74rem; font-weight: 700;
	background: var(--theme-color-brand-primary, #156dd1); color: var(--theme-color-text-on-brand, #fff); }
.prsp-filters.has-filters .prsp-filters-toggle-count { display: inline-flex; }
.prsp-filters-apply { flex: 0 0 auto; font: inherit; font-weight: 650; cursor: pointer; padding: 0.5rem 1.15rem; border-radius: 8px;
	border: 1px solid var(--theme-color-brand-primary, #156dd1); background: var(--theme-color-brand-primary, #156dd1); color: var(--theme-color-text-on-brand, #fff); }
.prsp-filters-apply:hover { background: color-mix(in srgb, var(--theme-color-brand-primary, #156dd1) 88%, #000); }
.prsp-filters-btn-text { font: inherit; cursor: pointer; padding: 0.4rem 0.85rem; border-radius: 8px;
	border: 1px solid var(--theme-color-border-default, #d7dce3); background: transparent; color: var(--theme-color-text-secondary, #45505f); }
.prsp-filters-btn-text:hover { background: var(--theme-color-background-tertiary, #eceef2); }

/* Slide-out drawer (CSS grid trick: 0fr -> 1fr animates height). The inner is a *pure* clip box; all the
   visible card chrome lives on .prsp-filters-drawer-card inside it. That way, on collapse the chrome shrinks
   *with* the animating height instead of vanishing instantly — the old rule gated padding/border/background
   on .drawer-open, so closing the drawer stripped the card in one frame while the height still animated for
   0.18s, making the quick-filters bar look like it popped out of the panel before disappearing. */
.prsp-filters-drawer { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 0.18s ease; }
.prsp-filters.drawer-open .prsp-filters-drawer { grid-template-rows: 1fr; }
.prsp-filters-drawer-inner { overflow: hidden; min-height: 0; }
.prsp-filters-drawer-card { margin-top: 0.6rem; padding: 0.95rem 1.1rem;
	border: 1px solid var(--theme-color-border-light, #e8ebf0); border-radius: 10px; background: var(--theme-color-background-panel, #fff); }
.prsp-filters-add { position: relative; margin: 0.4rem 0 0.2rem; }
.prsp-addfilter-trigger { display: inline-flex; align-items: center; gap: 0.35rem; }
/* Drawer footer: filter experience on the left, Clear/Reset/Apply on the right. */
.prsp-filters-footer { display: flex; align-items: flex-end; justify-content: space-between; gap: 1.5rem; flex-wrap: wrap;
	margin-top: 0.85rem; padding-top: 0.75rem; border-top: 1px solid var(--theme-color-border-light, #e8ebf0); }
.prsp-filters-experiences { flex: 0 1 auto; min-width: 0; }
.prsp-filters-actions { flex: 0 0 auto; display: flex; align-items: center; gap: 0.5rem; }

/* Quick Filters — a curated, one-interaction bar at the top of the drawer (above the clause list).
   Painted post-render into #PRSP_QuickFilters; hidden via :empty when the record set has none. */
.prsp-quickfilters { display: flex; align-items: center; flex-wrap: wrap; gap: 0.55rem 0.9rem;
	margin-bottom: 0.7rem; padding-bottom: 0.75rem; border-bottom: 1px solid var(--theme-color-border-light, #e8ebf0); }
.prsp-quickfilters:empty { display: none; }
.prsp-quickfilters-label { font-size: 0.72rem; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase;
	color: var(--theme-color-text-muted, #6b7686); }
.prsp-quickfilter { display: inline-flex; flex-direction: column; gap: 0.2rem; min-width: 0; }
.prsp-quickfilter-name { font-size: 0.72rem; font-weight: 600; color: var(--theme-color-text-secondary, #45505f); }
.prsp-quickfilter-input { font: inherit; font-size: 0.9rem; width: 13rem; max-width: 100%; padding: 0.4rem 0.7rem; border-radius: 8px;
	border: 1px solid var(--theme-color-border-default, #d7dce3); background: var(--theme-color-background-primary, #fff); color: var(--theme-color-text-primary, #1f2733); }
.prsp-quickfilter-input:focus { outline: none; border-color: var(--theme-color-brand-primary, #156dd1);
	box-shadow: 0 0 0 3px color-mix(in srgb, var(--theme-color-brand-primary, #156dd1) 16%, transparent); }
.prsp-quickfilter-daterange { display: inline-flex; align-items: center; gap: 0.35rem; }
.prsp-quickfilter-date { width: 9.5rem; }
.prsp-quickfilter-dash { color: var(--theme-color-text-muted, #6b7686); }
/* Entity quick control: the pict-section-picker mounts into this host (its own .pps chrome themes it). */
.prsp-quickfilter-entityhost { display: inline-block; width: 14rem; max-width: 100%; vertical-align: middle; }
/* Show-deleted switch (RecordSetListShowDeletedFilter): a labeled checkbox in the drawer actions row.
   Painted post-render into the host label; :empty hides it for record sets that haven't opted in. */
.prsp-filters-showdeleted { display: inline-flex; align-items: center; gap: 0.4rem; cursor: pointer; user-select: none;
	font-size: 0.88rem; color: var(--theme-color-text-secondary, #45505f); margin-right: 0.35rem; }
.prsp-filters-showdeleted:empty { display: none; }
.prsp-filters-showdeleted-checkbox { width: 1.05rem; height: 1.05rem; cursor: pointer; accent-color: var(--theme-color-brand-primary, #156dd1); }

/* Module-owned "Add filter" popover (replaces the old native <select> pickers). */
/* Moved to <body> on open and placed in document coordinates, so no ancestor overflow:hidden — the filter
   card, the slide-out drawer — can clip it, and it rides page scroll together with its trigger. */
.prsp-addfilter-pop { position: absolute; z-index: 30; min-width: 280px; max-width: 360px; display: none; }
.prsp-addfilter-pop.open { display: block; }
/* Transparent full-viewport backdrop: catches outside clicks to close (no document listener). */
.prsp-addfilter-backdrop { position: fixed; inset: 0; z-index: 0; }
.prsp-addfilter-panel { position: relative; z-index: 1; display: flex; flex-direction: column; max-height: min(70vh, 460px);
	background: var(--theme-color-background-panel, #fff); border: 1px solid var(--theme-color-border-default, #d7dce3);
	border-radius: 10px; box-shadow: 0 10px 28px rgba(17, 24, 39, 0.14); overflow: hidden; }
.prsp-addfilter-search { flex: 0 0 auto; display: flex; align-items: center; gap: 0.4rem; padding: 0.5rem 0.7rem; border-bottom: 1px solid var(--theme-color-border-light, #e8ebf0); }
.prsp-addfilter-search-ic { display: inline-flex; color: var(--theme-color-text-muted, #6b7686); font-size: 0.9rem; }
.prsp-addfilter-search input { flex: 1 1 auto; min-width: 0; font: inherit; font-size: 0.9rem; border: none; outline: none; background: transparent; color: var(--theme-color-text-primary, #1f2733); }
.prsp-addfilter-list { flex: 1 1 auto; overflow-y: auto; }
.prsp-addfilter-empty { padding: 0.7rem 0.8rem; color: var(--theme-color-text-muted, #6b7686); font-size: 0.86rem; }
.prsp-addfilter-field { border-bottom: 1px solid var(--theme-color-border-light, #eef1f5); }
.prsp-addfilter-field:last-child { border-bottom: none; }
.prsp-addfilter-field-btn { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; width: 100%;
	font: inherit; font-size: 0.9rem; text-align: left; cursor: pointer; padding: 0.5rem 0.75rem; border: none; background: transparent; color: var(--theme-color-text-primary, #1f2733); }
.prsp-addfilter-field-btn:hover { background: var(--theme-color-background-tertiary, #eceef2); }
.prsp-addfilter-chev { display: inline-flex; flex: 0 0 auto; color: var(--theme-color-text-muted, #6b7686); font-size: 0.85rem; transition: transform 0.15s ease; }
.prsp-addfilter-field.is-expanded .prsp-addfilter-chev { transform: rotate(90deg); }
.prsp-addfilter-clauses { display: flex; flex-direction: column; }
.prsp-addfilter-clause { display: flex; align-items: center; gap: 0.4rem; width: 100%; text-align: left; cursor: pointer;
	font: inherit; font-size: 0.85rem; padding: 0.4rem 0.8rem 0.4rem 1.6rem; border: none; background: transparent; color: var(--theme-color-text-secondary, #45505f); }
.prsp-addfilter-clause:hover { background: color-mix(in srgb, var(--theme-color-brand-primary, #156dd1) 10%, transparent); color: var(--theme-color-brand-primary, #156dd1); }
.prsp-addfilter-clause-ic { display: inline-flex; font-size: 0.8rem; }
`,
	CSSPriority: 500,

	Templates:
	[
		{
			// One coherent control: a search row (search input + a filters icon button that
			// shows the active-filter count and toggles the drawer + a Search button), and a
			// slide-out drawer beneath it holding the filter clauses, "add filter", the saved
			// Filter Experiences dropdown, and Clear / Reset / Apply. Search, Apply and Enter
			// all submit the form -> handleSearch (apply search + current filters).
			Hash: 'PRSP-SUBSET-Filters-Template',
			Template: /*html*/`
	<!-- DefaultPackage pict view template: [PRSP-SUBSET-Filters-Template] -->
	<div class="prsp-filters" id="PRSP_FilterBar">
		<form id="PRSP_Filter_Form" class="prsp-filters-bar" onsubmit="event.preventDefault(); event.stopPropagation(); _Pict.views['PRSP-Filters'].handleSearch(event, '{~D:Record.RecordSet~}', '{~D:Record.ViewContext~}'); return false;">
			{~T:PRSP-SUBSET-Filters-Template-Input-Fieldset~}
			{~T:PRSP-SUBSET-Filters-Template-Button-Fieldset~}
		</form>
		<div class="prsp-filters-drawer" id="PRSP_Filter_Drawer">
			<div class="prsp-filters-drawer-inner">
				<!-- The card carries all the panel chrome and lives *inside* the clip box, so it collapses
				     together with the animating height (see .prsp-filters-drawer-card in CSS). -->
				<div class="prsp-filters-drawer-card">
					<!-- Quick Filters: a curated, one-interaction bar painted post-render into this host
					     (empty when the record set has no quick filters → CSS :empty hides it). -->
					<div class="prsp-quickfilters" id="PRSP_QuickFilters"></div>
					<div id="PRSP_Filter_Instances" class="prsp-filters-clauses">
						{~FIV:Record~}
					</div>
					{~T:PRSP-SUBSET-Filters-Template-AddFilter-Fieldset~}
					<div class="prsp-filters-footer">
						{~T:PRSP-SUBSET-Filters-Template-ManageFilters-Fieldset~}
						{~T:PRSP-SUBSET-Filters-Template-DrawerActions-Fieldset~}
					</div>
				</div>
			</div>
		</div>
	</div>
	<!-- DefaultPackage end view template:	[PRSP-SUBSET-Filters-Template] -->
`
		},
		{
			Hash: 'PRSP-SUBSET-Filters-Template-Input-Fieldset',
			Template: /*html*/`
	<!-- DefaultPackage pict view template: [PRSP-SUBSET-Filters-Template-Input-Fieldset] -->
	<span class="prsp-filters-search">
		<span class="prsp-filters-search-ic">{~I:Search~}</span>
		<input id="search_filter" class="prsp-filters-input" type="text" name="filter" placeholder="Search…" autocomplete="off" aria-label="Search">
	</span>
	<!-- DefaultPackage end view template:	[PRSP-SUBSET-Filters-Template-Input-Fieldset] -->
`
		},
		{
			Hash: 'PRSP-SUBSET-Filters-Template-Button-Fieldset',
			Template: /*html*/`
	<!-- DefaultPackage pict view template: [PRSP-SUBSET-Filters-Template-Button-Fieldset] -->
	<button type="button" class="prsp-filters-toggle" id="PRSP_Filter_Toggle" title="Filters" aria-label="Filters" onclick="_Pict.views['PRSP-Filters'].toggleFilterDrawer()">
		<span class="prsp-filters-toggle-ic" id="PRSP_Filter_Icon"></span>
		<span class="prsp-filters-toggle-count" id="PRSP_Filter_Count"></span>
	</button>
	<button type="submit" class="prsp-filters-apply prsp-filters-apply-search" id="PRSP_Filter_Button_Apply">Search</button>
	<!-- DefaultPackage end view template:	[PRSP-SUBSET-Filters-Template-Button-Fieldset] -->
`
		},
		{
			Hash: 'PRSP-SUBSET-Filters-Template-ManageFilters-Fieldset',
			Template: /*html*/`
	<!-- DefaultPackage pict view template: [PRSP-SUBSET-Filters-Template-ManageFilters-Fieldset] -->
	<div class="prsp-filters-experiences">
		<div id="FilterPersistenceView-Container"></div>
	</div>
	<!-- DefaultPackage end view template:	[PRSP-SUBSET-Filters-Template-ManageFilters-Fieldset] -->
`
		},
		{
			Hash: 'PRSP-SUBSET-Filters-Template-DrawerActions-Fieldset',
			Template: /*html*/`
	<!-- DefaultPackage pict view template: [PRSP-SUBSET-Filters-Template-DrawerActions-Fieldset] -->
	<div class="prsp-filters-actions">
		<label class="prsp-filters-showdeleted" id="PRSP_ShowDeleted_Host" title="Include soft-deleted records in the results"></label>
		<button type="button" class="prsp-filters-btn-text" id="PRSP_Filter_Button_Clear" title="Clear all filters to a blank state" onclick="_Pict.views['PRSP-Filters'].handleClear(event, '{~D:Record.RecordSet~}', '{~D:Record.ViewContext~}')">Clear</button>
		<button type="button" class="prsp-filters-btn-text" id="PRSP_Filter_Button_Reset" title="Reset all filters to the last saved/defaulted state" onclick="_Pict.views['PRSP-Filters'].handleReset(event, '{~D:Record.RecordSet~}', '{~D:Record.ViewContext~}')">Reset</button>
		<button type="button" class="prsp-filters-apply" id="PRSP_Filter_Button_ApplyDrawer" onclick="_Pict.views['PRSP-Filters'].handleSearch(event, '{~D:Record.RecordSet~}', '{~D:Record.ViewContext~}')">Apply</button>
	</div>
	<!-- DefaultPackage end view template:	[PRSP-SUBSET-Filters-Template-DrawerActions-Fieldset] -->
`
		},
		{
			Hash: 'PRSP-SUBSET-Filters-Template-AddFilter-Fieldset',
			Template: /*html*/`
	<!-- DefaultPackage pict view template: [PRSP-SUBSET-Filters-Template-AddFilter-Fieldset] -->
	<div class="prsp-filters-add">
		<button type="button" class="prsp-filters-btn-text prsp-addfilter-trigger" id="PRSP_Filter_Button_Add" title="Add a new filter clause" onclick="_Pict.views['PRSP-Filters'].toggleAddFilterPopover(event, '{~D:Record.RecordSet~}', '{~D:Record.ViewContext~}')">{~I:Plus~} Add filter</button>
		<div class="prsp-addfilter-pop" id="PRSP_AddFilter_Popover"></div>
	</div>
	<!-- DefaultPackage end view template:	[PRSP-SUBSET-Filters-Template-AddFilter-Fieldset] -->
`
		},
		{
			Hash: 'PRSP-AddFilter-Popover',
			Template: /*html*/`
	<!-- DefaultPackage pict view template: [PRSP-AddFilter-Popover] -->
	<div class="prsp-addfilter-backdrop" onclick="_Pict.views['PRSP-Filters'].closeAddFilterPopover()"></div>
	<div class="prsp-addfilter-panel">
		<div class="prsp-addfilter-search">
			<span class="prsp-addfilter-search-ic">{~I:Search~}</span>
			<input type="text" id="PRSP_AddFilter_Search" placeholder="Search filters…" autocomplete="off" value="{~D:AppData.PRSPAddFilter.Search~}" oninput="_Pict.views['PRSP-Filters'].searchAddFilter(this.value)" onkeydown="if (event.key === 'Escape') { event.preventDefault(); _Pict.views['PRSP-Filters'].closeAddFilterPopover(); }">
		</div>
		<div class="prsp-addfilter-list" id="PRSP_AddFilter_List">
			{~T:PRSP-AddFilter-List~}
		</div>
	</div>
	<!-- DefaultPackage end view template: [PRSP-AddFilter-Popover] -->
`
		},
		{
			Hash: 'PRSP-AddFilter-List',
			Template: /*html*/`
	<!-- DefaultPackage pict view template: [PRSP-AddFilter-List] -->
	{~TS:PRSP-AddFilter-Field:AppData.PRSPAddFilter.Fields~}
	{~NE:AppData.PRSPAddFilter.IsEmpty^<div class="prsp-addfilter-empty">No filters found.</div>~}
	<!-- DefaultPackage end view template: [PRSP-AddFilter-List] -->
`
		},
		{
			Hash: 'PRSP-AddFilter-Field',
			Template: /*html*/`
	<!-- DefaultPackage pict view template: [PRSP-AddFilter-Field] -->
	<div class="prsp-addfilter-field {~D:Record.ExpandedClass~}">
		<button type="button" class="prsp-addfilter-field-btn" onclick="_Pict.views['PRSP-Filters'].toggleAddFilterField('{~D:Record.FilterKey~}')">
			<span class="prsp-addfilter-field-name">{~D:Record.DisplayName~}</span>
			<span class="prsp-addfilter-chev">{~I:ChevronRight~}</span>
		</button>
		<div class="prsp-addfilter-clauses">
			{~TS:PRSP-AddFilter-Clause:Record.ClausesToShow~}
		</div>
	</div>
	<!-- DefaultPackage end view template: [PRSP-AddFilter-Field] -->
`
		},
		{
			Hash: 'PRSP-AddFilter-Clause',
			Template: /*html*/`
	<!-- DefaultPackage pict view template: [PRSP-AddFilter-Clause] -->
	<button type="button" class="prsp-addfilter-clause" onclick="_Pict.views['PRSP-Filters'].addFilter(event, '{~D:AppData.PRSPAddFilter.RecordSet~}', '{~D:AppData.PRSPAddFilter.ViewContext~}', '{~D:Record.FilterKey~}', '{~D:Record.ClauseKey~}')">
		<span class="prsp-addfilter-clause-ic">{~I:Plus~}</span>
		<span>{~D:Record.DisplayName~}</span>
	</button>
	<!-- DefaultPackage end view template: [PRSP-AddFilter-Clause] -->
`
		},
		{
			// Quick Filters bar contents (painted into #PRSP_QuickFilters post-render). A small label +
			// one compact control per definition; each control drives a real, tagged clause.
			Hash: 'PRSP-QuickFilters-Bar',
			Template: /*html*/`
		<span class="prsp-quickfilters-label">Quick filters</span>
		{~TS:PRSP-QuickFilter-Item:Record.Filters~}
`
		},
		{
			// One quick filter: a name + exactly one control, chosen by the single-element-array slot
			// (text / date range / entity picker) populated for this item's control type.
			Hash: 'PRSP-QuickFilter-Item',
			Template: /*html*/`
		<div class="prsp-quickfilter">
			<span class="prsp-quickfilter-name">{~D:Record.Label~}</span>
			{~TS:PRSP-QuickFilter-Text:Record.TextSlot~}
			{~TS:PRSP-QuickFilter-Date:Record.DateSlot~}
			{~TS:PRSP-QuickFilter-Entity:Record.EntitySlot~}
			{~TS:PRSP-QuickFilter-Distinct:Record.DistinctSlot~}
		</div>
`
		},
		{
			// Text control (fuzzy match) — commits on change, which the browser fires on Enter and on blur
			// (never per-keystroke, so the re-render that an apply triggers can't steal focus mid-type).
			Hash: 'PRSP-QuickFilter-Text',
			Template: /*html*/`
		<input class="prsp-quickfilter-input" type="text" value="{~D:Record.Value~}" placeholder="{~D:Record.Placeholder~}" autocomplete="off"
			onchange="_Pict.views['PRSP-Filters'].applyQuickFilterText('{~D:Record.RecordSet~}', '{~D:Record.ViewContext~}', '{~D:Record.Field~}', '{~D:Record.ClauseKey~}', this.value)">
`
		},
		{
			// Date-range control — a from/to pair driving one DateRange clause (Values.Start / .End).
			Hash: 'PRSP-QuickFilter-Date',
			Template: /*html*/`
		<span class="prsp-quickfilter-daterange">
			<input type="date" class="prsp-quickfilter-input prsp-quickfilter-date" value="{~D:Record.StartValue~}" aria-label="{~D:Record.Label~} from"
				onchange="_Pict.views['PRSP-Filters'].applyQuickFilterDate('{~D:Record.RecordSet~}', '{~D:Record.ViewContext~}', '{~D:Record.Field~}', '{~D:Record.ClauseKey~}', 'start', this.value)">
			<span class="prsp-quickfilter-dash">–</span>
			<input type="date" class="prsp-quickfilter-input prsp-quickfilter-date" value="{~D:Record.EndValue~}" aria-label="{~D:Record.Label~} to"
				onchange="_Pict.views['PRSP-Filters'].applyQuickFilterDate('{~D:Record.RecordSet~}', '{~D:Record.ViewContext~}', '{~D:Record.Field~}', '{~D:Record.ClauseKey~}', 'end', this.value)">
		</span>
`
		},
		{
			// Entity control — a pict-section-picker mounts into this host (post-render, in
			// _mountQuickFilterEntity), so the quick filter reuses the real entity picker.
			Hash: 'PRSP-QuickFilter-Entity',
			Template: /*html*/`
		<span class="prsp-quickfilter-entityhost" id="{~D:Record.HostID~}"></span>
`
		},
		{
			// Distinct-values control — a multi-select pict-section-picker mounts into this host
			// (post-render, in _mountQuickFilterDistinct), its options the column's distinct values.
			Hash: 'PRSP-QuickFilter-Distinct',
			Template: /*html*/`
		<span class="prsp-quickfilter-entityhost" id="{~D:Record.HostID~}"></span>
`
		},
	],

	Renderables:
	[
		{
			RenderableHash: 'PRSP_Renderable_Filters',
			TemplateHash: 'PRSP-SUBSET-Filters-Template',
			DestinationAddress: '#PRSP_Filters_Container',
			RenderMethod: 'replace'
		},
		{
			RenderableHash: 'PRSP_AddFilter_Popover',
			TemplateHash: 'PRSP-AddFilter-Popover',
			ContentDestinationAddress: '#PRSP_AddFilter_Popover',
			RenderMethod: 'replace',
		},
		{
			RenderableHash: 'PRSP_AddFilter_List',
			TemplateHash: 'PRSP-AddFilter-List',
			ContentDestinationAddress: '#PRSP_AddFilter_List',
			RenderMethod: 'replace',
		},
	],

	Manifests: {},
};

//FIXME: export this from PSF?
const libPictViewDynamicForm = require('pict-section-form/source/views/Pict-View-DynamicForm.js');

const DynamicInputViewSectionDefinition = (
{
	"Hash": "PSRSDynamicInputs",
	"Name": "Custom Dynamic Inputs",
	"ViewHash": "PSRSFilterProxyView",

	"AutoMarshalDataOnSolve": true,
	"IncludeInMetatemplateSectionGeneration": false,

	"Manifests":
	{
		"Section":
		{
			"Scope": "PSRSDynamic",
			"Sections":
			[
				{
					"Hash": "PSRSDynamicInputs",
					"Name": "Dynamic Inputs"
				}
			],
			"Descriptors":
			{
				"PSRS.DynamicInputPlaceholder":
				{
					"Name": "DynamicInputPlaceholder",
					"Hash": "DynamicInputPlaceholder",
					"DataType": "String",
					"Macro":
					{
						"HTMLSelector": ""
					},
					"PictForm":
					{
						"Section": "PSRSDynamicInputs"
					}
				}
			}
		}
	}
});
class ViewRecordSetSUBSETFilters extends libPictView
{
	constructor(pFable, pOptions, pServiceHash)
	{
		let tmpOptions = Object.assign({}, _DEFAULT_CONFIGURATION_SUBSET_Filter, pOptions);
		super(pFable, tmpOptions, pServiceHash);
		/** @type {import('fable') & import('pict') & { PictSectionRecordSet: import('../Pict-Section-RecordSet.js') }} */
		this.pict;

		if (!this.pict.views[DynamicInputViewSectionDefinition.ViewHash])
		{
			const tmpViewConfiguration = Object.assign({}, DynamicInputViewSectionDefinition);
			this.pict.addView(tmpViewConfiguration.ViewHash, tmpViewConfiguration, libPictViewDynamicForm);
			this.pict.views[DynamicInputViewSectionDefinition.ViewHash].viewMarshalDestination = 'Bundle';
		}
		for (const tmpView of Object.values(require('./filters')))
		{
			if (tmpView.default_configuration.ViewIdentifier && !this.pict.views[tmpView.default_configuration.ViewIdentifier])
			{
				this.pict.addView(tmpView.default_configuration.ViewIdentifier, {}, tmpView);
			}
		}
		this.chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

		// Use a lookup table to find the index.
		this.lookup = typeof Uint8Array === 'undefined' ? [] : new Uint8Array(256);
		for (let i = 0; i < this.chars.length; i++)
		{
			this.lookup[this.chars.charCodeAt(i)] = i;
		}
		this.newFilterSearchApplied = false;
		this.addFilterCallback = null;
		this.removeFilterCallback = null;
		// Consolidated filter control state: drawer open/closed, and the last-applied search
		// string per record set (so a search no longer clears the search box on re-render).
		this._drawerOpen = false;
		this._searchString = {};
		// Render-epoch counter, bumped any time the filter list is re-rendered
		// or a new filter experience is applied. Deferred filter post-render
		// work (e.g. the setTimeout-scheduled transaction drain in
		// Pict-Template-FilterInstanceViews) captures the epoch at schedule
		// time and compares against the current value before running, so a
		// stale callback doesn't clobber DOM that now belongs to a different
		// filter experience.
		this._renderEpoch = 0;
		// Add-filter popover state (module-owned, replaces the old native <select> pickers).
		this._addFilterOpen = false;
		this._addFilterRecordSet = null;
		this._addFilterViewContext = null;
		this._addFilterSearch = '';
		this._addFilterExpandedKey = null;
		// FilterKeys to hide from the add-filter popover (e.g. internal/audit columns). Host apps
		// set this; it is merged with a per-record-set config `FilterFieldBlacklist`.
		this.filterFieldBlacklist = [];
		// The addresses that this page has made. For each filter in one, the texts from a link that it looks for. See serializeFilterExperience().
		/** @type {Map<string, Array<Set<string>>>} */
		this._ownExperiences = new Map();
		// How many addresses have been opened, and for each record set the number of the one whose filters are on. See applyFilterExperience().
		this._experienceCount = 0;
		/** @type {Map<string, number>} */
		this._lastExperiences = new Map();
		// The providers whose schema is there. See _loadFilterSchema().
		this._loadedProviders = new WeakSet();
	}

	/**
	 * Bump the render epoch. Call this whenever the active filter clauses are
	 * about to change in a way that would invalidate in-flight filter renders.
	 *
	 * @return {number} The new epoch value.
	 */
	bumpRenderEpoch()
	{
		this._renderEpoch++;
		return this._renderEpoch;
	}

	/**
	 * Sets a callback function to be executed after a filter is added.
	 * @param {function} pCallback - The callback function to be executed after a filter is added.
	 */
	setAddFilterCallback(pCallback)
	{
		this.addFilterCallback = pCallback;
	}

	/**
	 * Sets a callback function to be executed after a filter is removed.
	 * @param {function} pCallback - The callback function to be executed after a filter is removed.
	 */
	setRemoveFilterCallback(pCallback)
	{
		this.removeFilterCallback = pCallback;
	}

	/**
	 * Removes the callback function for adding a filter.
	 */
	removeAddFilterCallback()
	{
		this.addFilterCallback = null;
	}

	/**
	 * Removes the callback function for removing a filter.
	 */
	removeRemoveFilterCallback()
	{
		this.removeFilterCallback = null;
	}

	/**
	 * @return {string} - The marshalling prefix configured for filters. Usually 'Bundle.'
	 */
	getInformaryAddressPrefix()
	{
		return `${this.pict.views[DynamicInputViewSectionDefinition.ViewHash].viewMarshalDestination}.`;
	}

	/**
	 * @param {string} pAddress - The address of the informary to get the value from.
	 *
	 * @return {any} - The value at the given address, using the informary marshalling prefix.
	 */
	getInformaryScopedValue(pAddress)
	{
		const tmpCompositeAddress = `${this.getInformaryAddressPrefix()}${pAddress}`;
		return this.pict.resolveStateFromAddress(tmpCompositeAddress);
	}

	//NOTE: two methods below copied from the pict-section-form metacontroller
	//TODO: consider subclassing the dynamic view to somehow mark these as filter views so we can only operate on those views

	/**
	 * Marshals data from the view to the model, usually AppData (or configured data store).
	 * @returns {any} The result of the superclass's onMarshalFromView method.
	 */
	onMarshalFromView()
	{
		let tmpViewList = Object.keys(this.fable.views);
		for (let i = 0; i < tmpViewList.length; i++)
		{
			if (this.fable.views[tmpViewList[i]].isPictSectionForm)
			{
				this.fable.views[tmpViewList[i]].marshalFromView();
			}
		}
		return super.onMarshalFromView();
	}

	/**
	 * Marshals the data to the view from the model, usually AppData (or configured data store).
	 * @returns {any} The result of the super.onMarshalToView() method.
	 */
	onMarshalToView()
	{
		let tmpViewList = Object.keys(this.fable.views);
		for (let i = 0; i < tmpViewList.length; i++)
		{
			if (this.fable.views[tmpViewList[i]].isPictSectionForm)
			{
				this.fable.views[tmpViewList[i]].marshalToView();
			}
		}
		return super.onMarshalToView();
	}

	/** Toggle the slide-out filter drawer beneath the search bar. */
	toggleFilterDrawer()
	{
		this._drawerOpen = !this._drawerOpen;
		const tmpBar = document.getElementById('PRSP_FilterBar');
		if (tmpBar) { tmpBar.classList.toggle('drawer-open', this._drawerOpen); }
		return this._drawerOpen;
	}

	/**
	 * The current search term, read back from the active route URL (the source of truth) so
	 * the search box stays populated across re-renders and reflects bookmarked/filtered URLs.
	 * performSearch builds `.../FilteredTo/FBVOR~<field>~LK~<encoded %term%>~...` from the
	 * SearchFields, so the term is the first LK value in the FilteredTo segment.
	 *
	 * @return {string}
	 */
	_searchTermFromURL()
	{
		const tmpCurrent = this.pict.providers.PictRouter && this.pict.providers.PictRouter.router && this.pict.providers.PictRouter.router.current
			? this.pict.providers.PictRouter.router.current[0] : null;
		const tmpUrl = (tmpCurrent && (tmpCurrent.url || tmpCurrent.hashString)) || '';
		if (tmpUrl.indexOf('FilteredTo/') < 0) { return ''; }
		const tmpFilteredPart = (tmpUrl.split('FilteredTo/')[1] || '').split('/FilterExperience')[0];
		// A free-text search builds one `LK~%token%` clause PER token PER search field. Pull EVERY token value
		// (matching only the first truncated a multi-word search like "bridge over stream" to "bridge"), strip the
		// % wildcards, and drop the consecutive per-field repeat of each token, to rebuild the full search term.
		const tmpMatches = tmpFilteredPart.match(/LK~([^~/]+)/g);
		if (!tmpMatches) { return ''; }
		const tmpTokens = [];
		for (const tmpRawMatch of tmpMatches)
		{
			let tmpValue = tmpRawMatch.replace(/^LK~/, '');
			try { tmpValue = decodeURIComponent(tmpValue); } catch (pError) { /* leave raw */ }
			tmpValue = tmpValue.replace(/^%+|%+$/g, '');
			if (tmpValue.length > 0 && tmpValue !== tmpTokens[tmpTokens.length - 1]) { tmpTokens.push(tmpValue); }
		}
		return tmpTokens.join(' ');
	}

	/** The number of active (structured) filter clauses for a record set. */
	getActiveFilterCount(pRecordSet)
	{
		const tmpClauses = this.pict && this.pict.Bundle && this.pict.Bundle._ActiveFilterState && this.pict.Bundle._ActiveFilterState[pRecordSet]
			? this.pict.Bundle._ActiveFilterState[pRecordSet].FilterClauses : null;
		return Array.isArray(tmpClauses) ? tmpClauses.length : 0;
	}

	/**
	 * Repaint the filter-bar chrome after a (re)render: the filters icon (outline vs filled
	 * + count badge), the active-filter highlight, the persisted drawer-open state, and the
	 * search input value (so applying a search no longer clears the search box).
	 *
	 * @param {string} pRecordSet
	 */
	_paintFilterControls(pRecordSet)
	{
		const tmpBar = document.getElementById('PRSP_FilterBar');
		if (!tmpBar) { return; }
		const tmpCount = this.getActiveFilterCount(pRecordSet);
		tmpBar.classList.toggle('has-filters', tmpCount > 0);
		tmpBar.classList.toggle('drawer-open', !!this._drawerOpen);
		const tmpIcon = document.getElementById('PRSP_Filter_Icon');
		if (tmpIcon) { tmpIcon.innerHTML = (tmpCount > 0) ? ViewRecordSetSUBSETFilters.FilterIconFilled : ViewRecordSetSUBSETFilters.FilterIconOutline; }
		const tmpCountEl = document.getElementById('PRSP_Filter_Count');
		if (tmpCountEl) { tmpCountEl.textContent = (tmpCount > 0) ? String(tmpCount) : ''; }
		const tmpInput = document.getElementById('search_filter');
		if (tmpInput) { tmpInput.value = this._searchTermFromURL(); }
	}

	/**
	 * Paint the Quick Filters bar into #PRSP_QuickFilters from the record set's quick-filter definitions
	 * (host config or clever defaults), each control seeded with its clause's current value. Phase 1
	 * renders the text controls; date/entity controls follow. Empty → the bar's :empty CSS hides it.
	 *
	 * @param {string} pRecordSet @param {string} pViewContext
	 */
	_renderQuickFilters(pRecordSet, pViewContext)
	{
		if (!document.getElementById('PRSP_QuickFilters')) { return; }
		const tmpProvider = this.pict.providers['RSP-Provider-' + pRecordSet];
		if (!tmpProvider || typeof tmpProvider.getQuickFilterDefinitions !== 'function')
		{
			this.pict.ContentAssignment.assignContent('#PRSP_QuickFilters', '');
			return;
		}
		// Build one item per definition, populating exactly one control slot (text / date / entity).
		// `quickFiltersAutoDefault` (host-settable, default on) gates the clever schema defaults: a host
		// can set it false to make quick filters opt-in (only record sets with an explicit config show).
		const tmpEntityMounts = [];
		const tmpDistinctMounts = [];
		const tmpItems = tmpProvider.getQuickFilterDefinitions(this.quickFiltersAutoDefault).map((pDefinition) =>
		{
			const tmpBase = { Field: pDefinition.Field, ClauseKey: pDefinition.ClauseKey, Label: pDefinition.Label, RecordSet: pRecordSet, ViewContext: pViewContext };
			const tmpItem = { Label: pDefinition.Label, TextSlot: [], DateSlot: [], EntitySlot: [], DistinctSlot: [] };
			if (pDefinition.Control === 'text')
			{
				tmpItem.TextSlot = [ Object.assign({}, tmpBase, { Value: linkText(this.pict, tmpProvider.getQuickFilterClauseValue(pDefinition.Field)), Placeholder: `Search ${pDefinition.Label}…` }) ];
			}
			else if (pDefinition.Control === 'daterange')
			{
				const tmpRange = tmpProvider.getQuickFilterDateRangeValue(pDefinition.Field);
				tmpItem.DateSlot = [ Object.assign({}, tmpBase, { StartValue: linkText(this.pict, tmpRange.Start), EndValue: linkText(this.pict, tmpRange.End) }) ];
			}
			else if (pDefinition.Control === 'entity')
			{
				const tmpHostID = `PRSP_QuickEntity_${pRecordSet}_${pDefinition.Field}`;
				tmpItem.EntitySlot = [ Object.assign({}, tmpBase, { HostID: tmpHostID }) ];
				tmpEntityMounts.push(Object.assign({}, tmpBase, { HostID: tmpHostID }));
			}
			else if (pDefinition.Control === 'distinct')
			{
				const tmpHostID = `PRSP_QuickDistinct_${pRecordSet}_${pDefinition.Field}`;
				tmpItem.DistinctSlot = [ Object.assign({}, tmpBase, { HostID: tmpHostID }) ];
				tmpDistinctMounts.push(Object.assign({}, tmpBase, { HostID: tmpHostID }));
			}
			return tmpItem;
		});
		const tmpHTML = (tmpItems.length > 0) ? this.pict.parseTemplateByHash('PRSP-QuickFilters-Bar', { Filters: tmpItems }) : '';
		this.pict.ContentAssignment.assignContent('#PRSP_QuickFilters', tmpHTML);
		// Entity / distinct controls: mount (or re-mount) a picker into each host after the wholesale re-render.
		tmpEntityMounts.forEach((pMount) => this._mountQuickFilterEntity(pRecordSet, pViewContext, pMount));
		tmpDistinctMounts.forEach((pMount) => this._mountQuickFilterDistinct(pRecordSet, pViewContext, pMount));
	}

	/**
	 * Mount (idempotently) a pict-section-picker into a quick-filter entity host, configured from the
	 * field's entity clause descriptor (RemoteTable / search columns / value column), single-select.
	 * On change it upserts the clause + applies. Re-runs after each render (the bar repaints wholesale),
	 * mirroring the form adapter's re-mount pattern. No-op if the picker module isn't registered.
	 *
	 * @param {string} pRecordSet @param {string} pViewContext @param {Record<string, any>} pMount
	 */
	_mountQuickFilterEntity(pRecordSet, pViewContext, pMount)
	{
		if (!document.getElementById(pMount.HostID)) { return; }
		const tmpPickerProvider = this.pict.providers['Pict-Section-Picker'];
		const tmpProvider = this.pict.providers['RSP-Provider-' + pRecordSet];
		if (!tmpPickerProvider || typeof tmpPickerProvider.createEntityPicker !== 'function' || !tmpProvider) { return; }
		const tmpDescriptor = tmpProvider.getFilterClauseSchemaForKey(pMount.Field)?.AvailableClauses?.find?.((pClause) => pClause.ClauseKey === pMount.ClauseKey);
		if (!tmpDescriptor || !tmpDescriptor.RemoteTable) { return; }
		const tmpSearchFields = Array.isArray(tmpDescriptor.ExternalFilterByColumns) && tmpDescriptor.ExternalFilterByColumns.length > 0 ? tmpDescriptor.ExternalFilterByColumns : [ 'Name' ];
		// ScopeToRecordSet knob: limit the picker to the values present in this recordset's data
		// (FBL~<col>~INN~<distinct>) so it doesn't list the whole remote table. Pre-fetch the
		// distinct set, then re-mount once it resolves so the first open is already scoped.
		let tmpScopeBaseFilter = undefined;
		if (tmpDescriptor.ScopeToRecordSet && tmpDescriptor.FilterByColumn && typeof tmpProvider.getRecordSetColumnDistinct === 'function')
		{
			const tmpScopeColumn = tmpDescriptor.FilterByColumn;
			if (!tmpProvider._scopeDistinctCache || !Array.isArray(tmpProvider._scopeDistinctCache[tmpScopeColumn]))
			{
				tmpProvider.getRecordSetColumnDistinct(tmpScopeColumn, () => this._mountQuickFilterEntity(pRecordSet, pViewContext, pMount));
			}
			tmpScopeBaseFilter = () =>
			{
				const tmpVals = (tmpProvider._scopeDistinctCache || {})[tmpScopeColumn];
				return (Array.isArray(tmpVals) && tmpVals.length > 0) ? `FBL~${tmpScopeColumn}~INN~${tmpVals.join(',')}` : '';
			};
		}
		const tmpPickerConfig =
		{
			DestinationAddress: `#${pMount.HostID}`,
			// Quick filters stay single-select for a fast pick (the full drawer entity filter can be multi).
			Mode: 'single',
			Entity: tmpDescriptor.RemoteTable,
			ValueField: tmpDescriptor.JoinExternalConnectionColumn || `ID${tmpDescriptor.RemoteTable}`,
			SearchFields: tmpSearchFields,
			TextField: tmpSearchFields[0],
			// Composed, disambiguated option/chip label (e.g. "Brian Smith (brian@…)") — falls back to
			// TextField when the entity has no list-entry template.
			TextTemplate: tmpDescriptor.EntityListEntryTemplate || undefined,
			Placeholder: `Select ${pMount.Label}…`,
			// A filter's natural zero state is "Any" — the pinned clear row / inline × empty the
			// selection, OnChange(null) flows through the upsert, and the clause is removed.
			AllowClear: true,
			ClearLabel: 'Any',
			OnChange: (pValue) => this.applyQuickFilterEntity(pRecordSet, pViewContext, pMount.Field, pMount.ClauseKey, pValue),
			BaseFilter: tmpScopeBaseFilter,
		};
		// Field decoration (module policy): when this entity is opted in, the picker offers a ⚙ to pin an
		// extra column onto each row to tell same-named records apart. Resolved per entity by the
		// metacontroller; GUID / audit / value / text columns are hidden.
		if (this.pict.PictSectionRecordSet)
		{
			this.pict.PictSectionRecordSet.applyFieldDecoration(tmpPickerConfig, tmpDescriptor.RemoteTable);
			this.pict.PictSectionRecordSet.applyRecordText?.(tmpPickerConfig);
		}
		const tmpView = tmpPickerProvider.createEntityPicker(`Quick-Picker-${pRecordSet}-${pMount.Field}`, tmpPickerConfig);
		if (!tmpView) { return; }
		tmpView.render();
		const tmpCurrent = (typeof tmpProvider.getQuickFilterEntityValue === 'function') ? tmpProvider.getQuickFilterEntityValue(pMount.Field) : [];
		tmpView.setValue((Array.isArray(tmpCurrent) && tmpCurrent.length > 0) ? tmpCurrent[0] : '');
	}

	/**
	 * Create any filter clauses a record set DEFAULTS to, before its first fetch runs.
	 *
	 * `DefaultRelativeDays` seeds a trailing date window, but the seed only ever ran as a
	 * side effect of `getQuickFilterDefinitions`, and the only thing that calls that is this
	 * view's own `onAfterRender` -- which happens AFTER the records have already come back.
	 * So the date landed in the input box while the grid showed everything, and the customer's
	 * "default to the last year" quietly meant "last year, once you press Apply". There is no
	 * staged-vs-applied split to respect here: the seed writes into the same
	 * `_ActiveFilterState[...].FilterClauses` array the fetch reads, so the fix is purely a
	 * matter of running it earlier.
	 *
	 * Seeding is safe to force: `_seedRelativeDateDefaults` is once-per-field, refuses to
	 * write over a bound that already has a value, and can only ever create a clause for a
	 * field that configured `DefaultRelativeDays`. Call this AFTER any URL / filter-experience
	 * hydration so a shared link still wins.
	 *
	 * The schema must resolve first -- `DefaultRelativeDays` is read off the filter schema,
	 * which is only built once the entity schema returns.
	 *
	 * @param {string} pRecordSet - The record set whose defaults should be seeded.
	 * @return {Promise<void>}
	 */
	async seedDefaultFilterClauses(pRecordSet)
	{
		const tmpProvider = this.pict.providers['RSP-Provider-' + pRecordSet];
		if (!tmpProvider || (typeof tmpProvider.getQuickFilterDefinitions !== 'function'))
		{
			return;
		}
		try
		{
			if (typeof tmpProvider.getRecordSchema === 'function')
			{
				await tmpProvider.getRecordSchema();
			}
			// Asking for the definitions performs the seed; everything else it does is a read.
			tmpProvider.getQuickFilterDefinitions(this.quickFiltersAutoDefault);
		}
		catch (pError)
		{
			// A default that cannot be resolved must never block the page from loading.
			this.pict.log.warn(`[PRSP-Filters] Could not seed default filter clauses for [${pRecordSet}]: ${pError?.message || pError}`);
		}
	}

	/**
	 * The distinct-value filter a clause should actually fetch with: its static `DistinctFilter`
	 * narrowed by the CURRENT selection of every field named in `CascadeFrom`.
	 *
	 * This is what makes one quick filter depend on another — pick a Site and the Product list
	 * collapses to the products that Site actually has. A parent with nothing picked narrows
	 * nothing, so the child lists everything, which is the right zero state for a filter.
	 *
	 * `CascadeFrom` names FIELDS, and every filter definition's key equals its `FilterByColumn`,
	 * so a field name is also the column to constrain. The returned string feeds both the fetch
	 * and the provider's distinct cache key, so each distinct parent selection caches separately
	 * and switching back to a previous Site is instant.
	 *
	 * @param {Record<string, any>} pProvider - The recordset provider (`RSP-Provider-<RecordSet>`).
	 * @param {Record<string, any>} pDescriptor - The clause descriptor.
	 * @return {string} The FoxHound filter stanza chain, or '' for no filter.
	 */
	resolveCascadedDistinctFilter(pProvider, pDescriptor)
	{
		let tmpFilter = pDescriptor.DistinctFilter || '';
		const tmpParentFields = Array.isArray(pDescriptor.CascadeFrom) ? pDescriptor.CascadeFrom : [];
		if ((tmpParentFields.length === 0) || !pProvider || (typeof pProvider.getQuickFilterEntityValue !== 'function'))
		{
			return tmpFilter;
		}
		for (const tmpParentField of tmpParentFields)
		{
			const tmpValues = pProvider.getQuickFilterEntityValue(tmpParentField);
			if (!Array.isArray(tmpValues) || (tmpValues.length === 0)) { continue; }
			// A value carrying a comma would split the IN list, so those are skipped rather
			// than silently widening the child list to the wrong set.
			const tmpUsable = tmpValues.filter((pValue) => String(pValue).indexOf(',') === -1);
			if (tmpUsable.length === 0) { continue; }
			tmpFilter += `${tmpFilter ? '~' : ''}FBL~${tmpParentField}~INN~${tmpUsable.map(requestText).join(',')}`;
		}
		return tmpFilter;
	}

	/**
	 * The quick-filter fields that declare `CascadeFrom` containing `pParentField`.
	 *
	 * @param {Record<string, any>} pProvider @param {string} pParentField
	 * @return {Array<Record<string, any>>} Quick-filter definitions that depend on the parent.
	 */
	resolveCascadeChildren(pProvider, pParentField)
	{
		if (!pProvider || (typeof pProvider.getQuickFilterDefinitions !== 'function')) { return []; }
		return pProvider.getQuickFilterDefinitions(this.quickFiltersAutoDefault).filter((pDefinition) =>
		{
			if (pDefinition.Control !== 'distinct') { return false; }
			const tmpDescriptor = pProvider.getFilterClauseSchemaForKey(pDefinition.Field)?.AvailableClauses?.find?.((pClause) => pClause.ClauseKey === pDefinition.ClauseKey);
			return !!tmpDescriptor && Array.isArray(tmpDescriptor.CascadeFrom) && tmpDescriptor.CascadeFrom.indexOf(pParentField) !== -1;
		});
	}

	/**
	 * After a parent selection changes, DROP each dependent child's staged selection and re-mount
	 * its picker against the newly narrowed option list.
	 *
	 * The selection is dropped rather than kept because a child value that the new parent does not
	 * have would otherwise stay staged and commit an unsatisfiable filter — the user picks a
	 * different Site and the grid comes back empty with no visible reason why.
	 *
	 * @param {string} pRecordSet @param {string} pViewContext @param {string} pParentField
	 */
	refreshCascadeChildren(pRecordSet, pViewContext, pParentField)
	{
		const tmpProvider = this.pict.providers['RSP-Provider-' + pRecordSet];
		if (!tmpProvider) { return; }
		for (const tmpChild of this.resolveCascadeChildren(tmpProvider, pParentField))
		{
			if (typeof tmpProvider.upsertQuickFilterEntity === 'function')
			{
				tmpProvider.upsertQuickFilterEntity(tmpChild.Field, tmpChild.ClauseKey, []);
			}
			this._mountQuickFilterDistinct(pRecordSet, pViewContext,
				{
					Field: tmpChild.Field, ClauseKey: tmpChild.ClauseKey, Label: tmpChild.Label,
					RecordSet: pRecordSet, ViewContext: pViewContext,
					HostID: `PRSP_QuickDistinct_${pRecordSet}_${tmpChild.Field}`,
				});
		}
	}

	/**
	 * Mount (idempotently) a multi-select pict-section-picker into a quick-filter distinct host,
	 * its options the clause's static `Options` or the column's distinct values (fetched + cached
	 * on the recordset provider; re-mounted once the fetch resolves so the options fill in). The
	 * picker substring-filters static options client-side, so search works without a server trip.
	 * On change it STAGES the clause (Values array) — Apply / Search commits. No-op if the picker
	 * module isn't registered.
	 *
	 * @param {string} pRecordSet @param {string} pViewContext @param {Record<string, any>} pMount
	 */
	_mountQuickFilterDistinct(pRecordSet, pViewContext, pMount)
	{
		if (!document.getElementById(pMount.HostID)) { return; }
		const tmpPickerProvider = this.pict.providers['Pict-Section-Picker'];
		const tmpProvider = this.pict.providers['RSP-Provider-' + pRecordSet];
		if (!tmpPickerProvider || typeof tmpPickerProvider.createPicker !== 'function' || !tmpProvider) { return; }
		const tmpDescriptor = tmpProvider.getFilterClauseSchemaForKey(pMount.Field)?.AvailableClauses?.find?.((pClause) => pClause.ClauseKey === pMount.ClauseKey);
		if (!tmpDescriptor || !tmpDescriptor.FilterByColumn) { return; }
		let tmpValues;
		if (Array.isArray(tmpDescriptor.Options) && tmpDescriptor.Options.length > 0)
		{
			tmpValues = tmpDescriptor.Options;
		}
		else
		{
			// CascadeFrom narrows this list by whatever its parent filters currently hold, so the
			// filter is resolved per mount rather than read straight off the descriptor.
			const tmpDistinctFilter = this.resolveCascadedDistinctFilter(tmpProvider, tmpDescriptor);
			const tmpCacheKey = tmpDistinctFilter ? `${tmpDescriptor.FilterByColumn}::${tmpDistinctFilter}` : tmpDescriptor.FilterByColumn;
			tmpValues = (tmpProvider._scopeDistinctCache || {})[tmpCacheKey];
			if (!Array.isArray(tmpValues) && typeof tmpProvider.getRecordSetColumnDistinct === 'function')
			{
				tmpProvider.getRecordSetColumnDistinct(tmpDescriptor.FilterByColumn, { Filter: tmpDistinctFilter },
					() => this._mountQuickFilterDistinct(pRecordSet, pViewContext, pMount));
				tmpValues = [];
			}
		}
		const tmpOptions = (Array.isArray(tmpValues) ? tmpValues : []).map((pValue) => ({ Value: pValue, Text: libFilterDistinctSelectedValueList.optionText(tmpDescriptor, pValue) }));
		const tmpView = tmpPickerProvider.createPicker(`Quick-Distinct-${pRecordSet}-${pMount.Field}`,
		{
			DestinationAddress: `#${pMount.HostID}`,
			// Multi-select: "any of the checked values" is the natural distinct-filter semantic.
			Mode: 'multi',
			Options: tmpOptions,
			Placeholder: `Select ${pMount.Label}…`,
			OnChange: (pValuesArray) => this.applyQuickFilterDistinct(pRecordSet, pViewContext, pMount.Field, pMount.ClauseKey, pValuesArray),
		});
		if (!tmpView) { return; }
		tmpView.render();
		const tmpCurrent = (typeof tmpProvider.getQuickFilterEntityValue === 'function') ? tmpProvider.getQuickFilterEntityValue(pMount.Field) : [];
		// A value from a link can have look-alikes in it, see linkedText(). The picker knows it as the option that it looks like.
		const tmpOptionValues = new Set(tmpOptions.map((pOption) => pOption.Value));
		tmpView.setValue((Array.isArray(tmpCurrent) ? tmpCurrent : []).map((pValue) => (tmpOptionValues.has(originalText(pValue)) ? originalText(pValue) : pValue)));
	}

	/**
	 * Apply a text quick filter: upsert (or clear) its tagged clause, then run the standard search +
	 * serialize path. Commits on blur / Enter (not per-keystroke) so the re-render never steals focus.
	 *
	 * @param {string} pRecordSet @param {string} pViewContext @param {string} pField @param {string} pClauseKey @param {string} pValue
	 */
	/**
	 * Flip the show-deleted switch (the drawer-footer checkbox, RecordSetListShowDeletedFilter
	 * recordsets). The switch is a REAL clause — a RawFilter referencing the Deleted column, which
	 * suppresses the automatic `Deleted = 0` so soft-deleted rows enumerate — upserted into the
	 * active filter state and applied through the normal search flow. Because the clause changes
	 * the serialized filter experience, the route URL always changes: the fetch reliably fires,
	 * and the state survives reloads and shared links. Clear/Reset drop it like any clause.
	 *
	 * @param {string} pRecordSet - The record set the toggle belongs to
	 * @param {string} pViewContext - The view context (List, Dashboard)
	 * @param {boolean} pChecked - Whether deleted records should be included
	 */
	toggleShowDeletedFilter(pRecordSet, pViewContext, pChecked)
	{
		const tmpProvider = this.pict.providers['RSP-Provider-' + pRecordSet];
		if (!tmpProvider || typeof tmpProvider.setShowDeletedFilterValue !== 'function')
		{
			return;
		}
		tmpProvider.setShowDeletedFilterValue(pChecked === true);
		this.handleSearch(null, pRecordSet, pViewContext);
	}

	/**
	 * Paint the show-deleted checkbox into its drawer-footer host (next to Clear/Reset/Apply),
	 * seeded from the clause's presence. Painted post-render like the quick bar; empty when the
	 * record set hasn't opted in via RecordSetListShowDeletedFilter.
	 *
	 * @param {string} pRecordSet @param {string} pViewContext
	 */
	_renderShowDeletedControl(pRecordSet, pViewContext)
	{
		if (!document.getElementById('PRSP_ShowDeleted_Host')) { return; }
		const tmpRecordSetConfiguration = this.pict.PictSectionRecordSet?.recordSetProviderConfigurations?.[pRecordSet] || {};
		if (tmpRecordSetConfiguration.RecordSetListShowDeletedFilter !== true)
		{
			this.pict.ContentAssignment.assignContent('#PRSP_ShowDeleted_Host', '');
			return;
		}
		const tmpProvider = this.pict.providers['RSP-Provider-' + pRecordSet];
		const tmpChecked = (tmpProvider && typeof tmpProvider.getShowDeletedFilterValue === 'function' && tmpProvider.getShowDeletedFilterValue()) ? 'checked' : '';
		this.pict.ContentAssignment.assignContent('#PRSP_ShowDeleted_Host',
			`<input class="prsp-filters-showdeleted-checkbox" type="checkbox" ${tmpChecked} onchange="_Pict.views['PRSP-Filters'].toggleShowDeletedFilter('${pRecordSet}', '${pViewContext}', this.checked)"> Show deleted`);
	}

	applyQuickFilterText(pRecordSet, pViewContext, pField, pClauseKey, pValue)
	{
		this.bumpRenderEpoch();
		const tmpProvider = this.pict.providers['RSP-Provider-' + pRecordSet];
		if (tmpProvider && typeof tmpProvider.upsertQuickFilterClauseValue === 'function')
		{
			tmpProvider.upsertQuickFilterClauseValue(pField, pClauseKey, (pValue === undefined || pValue === null) ? '' : String(pValue).trim());
		}
		// Stage the clause into the active filter state but DON'T fetch — the
		// user explicitly clicks Apply / Search to commit. Avoids two URL fetches
		// (one stale, one not) when adjacent inputs change in quick succession
		// (e.g. the From / To dates of a DateRange both fire `change` events
		// within ~50ms — the GE-only fetch finishes after the GE+LE fetch and
		// overwrites the recordset state with stale data).
	}

	/**
	 * Stage one bound (`start`/`end`) of a field's DateRange quick-filter clause.
	 * Doesn't fire the search — that waits for the user to click Apply / Search,
	 * so the From and To inputs change once each without racing the fetch.
	 *
	 * @param {string} pRecordSet @param {string} pViewContext @param {string} pField @param {string} pClauseKey @param {'start'|'end'} pWhich @param {string} pValue
	 */
	applyQuickFilterDate(pRecordSet, pViewContext, pField, pClauseKey, pWhich, pValue)
	{
		this.bumpRenderEpoch();
		const tmpProvider = this.pict.providers['RSP-Provider-' + pRecordSet];
		if (tmpProvider && typeof tmpProvider.upsertQuickFilterDateRange === 'function')
		{
			tmpProvider.upsertQuickFilterDateRange(pField, pClauseKey, pWhich, (pValue === undefined || pValue === null) ? '' : pValue);
		}
	}

	/**
	 * Stage a field's entity quick-filter selection. Doesn't fire the search —
	 * commit happens on Apply / Search.
	 *
	 * @param {string} pRecordSet @param {string} pViewContext @param {string} pField @param {string} pClauseKey @param {any} pValue
	 */
	applyQuickFilterEntity(pRecordSet, pViewContext, pField, pClauseKey, pValue)
	{
		this.bumpRenderEpoch();
		const tmpProvider = this.pict.providers['RSP-Provider-' + pRecordSet];
		if (tmpProvider && typeof tmpProvider.upsertQuickFilterEntity === 'function')
		{
			tmpProvider.upsertQuickFilterEntity(pField, pClauseKey, pValue);
		}
		// An entity filter can be a cascade parent too (pick a Project, narrow the Mix Designs).
		this.refreshCascadeChildren(pRecordSet, pViewContext, pField);
	}

	/**
	 * Stage a field's distinct quick-filter selection (the Values array of its
	 * DistinctSelectedValueList clause). Doesn't fire the search — commit happens
	 * on Apply / Search.
	 *
	 * @param {string} pRecordSet @param {string} pViewContext @param {string} pField @param {string} pClauseKey @param {Array<any>} pValues
	 */
	applyQuickFilterDistinct(pRecordSet, pViewContext, pField, pClauseKey, pValues)
	{
		this.bumpRenderEpoch();
		const tmpProvider = this.pict.providers['RSP-Provider-' + pRecordSet];
		if (tmpProvider && typeof tmpProvider.upsertQuickFilterEntity === 'function')
		{
			tmpProvider.upsertQuickFilterEntity(pField, pClauseKey, pValues);
		}
		// Anything declaring CascadeFrom on this field now has a different option list.
		this.refreshCascadeChildren(pRecordSet, pViewContext, pField);
	}

	/**
	 * @param {Event} pEvent - The DOM event that triggered the search
	 * @param {string} pRecordSet - The record set being filtered
	 * @param {string} pViewContext - The view context for the filter (ex. List, Dashboard)
	 */
	handleSearch(pEvent, pRecordSet, pViewContext)
	{
		if (pEvent) { pEvent.preventDefault(); pEvent.stopPropagation(); } // don't submit the form
		this.newFilterSearchApplied = true;
		const tmpSearchString = this.pict.ContentAssignment.readContent(`input[name="filter"]`);
		// Remember the applied search so the re-render below doesn't blank the search box.
		this._searchString[pRecordSet] = tmpSearchString ? String(tmpSearchString) : '';
		this.performSearch(pRecordSet, pViewContext, this._searchString[pRecordSet]);
	}

	/**
	 * @param {string} pRecordSet - The record set being filtered
	 * @param {string} pViewContext - The view context for the filter (ex. List, Dashboard)
	 * @param {string} [pFilterString] - The filter string to apply, defaults to a single space if not provided
	 */
	performSearch(pRecordSet, pViewContext, pFilterString)
	{
		this.bumpRenderEpoch();
		const tmpPictRouter = this.pict.providers.PictRouter;
		const tmpProviderConfiguration = this.pict.PictSectionRecordSet.recordSetProviderConfigurations[pRecordSet];
		let filterExpr = '';
		if (pFilterString)
		{
			/** @type {Array<string>} */
			const searchFields = tmpProviderConfiguration?.SearchFields ?? [ 'Name' ];
			// Tokenize the query on whitespace: AND one clause per token, and within each token OR across the
			// search fields inside a parenthesized group (FOP..FCP). This lets a value split across columns —
			// e.g. a person's NameFirst + NameLast — still match a multi-word query like "Derek Woods" (no single
			// column ever contains the whole phrase, so the old whole-phrase-per-field chain returned nothing).
			// Each token's OR group is self-contained by its paren, so the group is anchored (no unconstrained
			// all-FBVOR match-everything bug) AND the tokens AND cleanly with each other and any other clauses.
			const tmpSearchTokens = String(pFilterString).split(/\s+/).map((pToken) => pToken.trim()).filter((pToken) => pToken.length > 0);
			filterExpr = tmpSearchTokens.map((pToken) =>
			{
				const tmpEncoded = encodeURIComponent(`%${pToken}%`);
				if (searchFields.length === 1) { return `FBV~${searchFields[0]}~LK~${tmpEncoded}`; }
				const tmpTokenClause = searchFields.map((filterField, filterIndex) => `${filterIndex === 0 ? 'FBV' : 'FBVOR'}~${filterField}~LK~${tmpEncoded}`).join('~');
				return `FOP~0~(~0~${tmpTokenClause}~FCP~0~)~0`;
			}).join('~');
		}
		let tmpURLTemplate = tmpProviderConfiguration[`RecordSetFilterURLTemplate-${pViewContext}`] || tmpProviderConfiguration[`RecordSetFilterURLTemplate-Default`];
		if (!tmpURLTemplate)
		{
			if (pViewContext === 'Dashboard' || pViewContext === 'List')
			{
				tmpURLTemplate = `/PSRS/${pRecordSet}/${pViewContext}/FilteredTo/{~D:Record.FilterString~}`;
			}
		}
		let tmpURL;
		if (tmpURLTemplate)
		{
			tmpURL = this.pict.parseTemplate(tmpURLTemplate,
				{
					RecordSet: pRecordSet,
					FilterString: filterExpr,
				});
		}
		else
		{
			tmpURL = `/PSRS/${pRecordSet}/List/FilteredTo/${filterExpr}`;
		}
		if (tmpURL.endsWith('FilteredTo/') || tmpURL.includes('FilteredTo//'))
		{
			tmpURL = tmpURL.replace(/\/FilteredTo\//, '');
		}
		this.render(undefined, undefined, { RecordSet: pRecordSet, ViewContext: pViewContext });
		this.serializeFilterExperience(this.pict.Bundle._ActiveFilterState[pRecordSet]?.FilterClauses).then((pFilterExperienceSerialized) =>
		{
			if (pFilterExperienceSerialized)
			{
				tmpURL += `/FilterExperience/${encodeURIComponent(pFilterExperienceSerialized)}`;
			}
			//FIXME: this doesn't force a re-render if other filters have changes, but aren't in the URL - so we either need to put them in the URL, or force a re-render based on the filter states
			tmpPictRouter.router.navigate(tmpURL);
			// always store the last used filter experience search, even if they don't save it
			this.pict.providers.FilterDataProvider.setLastUsedFilterExperience(null, pRecordSet, pViewContext);
		});
		// new search means this can't be out of date anymore
		this.pict.providers.FilterDataProvider.filterExperienceModifiedFromURLHash = false;
		this.newFilterSearchApplied = false;
	}

	/**
	 * Clear all filter clauses for the given record set and view context.
	 * @param {Event} pEvent - The DOM event that triggered the search
	 * @param {string} pRecordSet - The record set being filtered
	 * @param {string} pViewContext - The view context for the filter (ex. List, Dashboard)
	 */
	handleClear(pEvent, pRecordSet, pViewContext)
	{
		if (pEvent) pEvent.preventDefault();
		this.bumpRenderEpoch();
		this.pict.ContentAssignment.assignContent('input[name="filter"]', '');
		this._searchString[pRecordSet] = '';
		this.pict.Bundle._ActiveFilterState[pRecordSet].FilterClauses = [];
		this.pict.providers.FilterDataProvider.removeDefaultFilterExperience(pRecordSet, pViewContext);
		this.performSearch(pRecordSet, pViewContext, '');
	}

	// NOTE: Reset means to default state, Clear means to no filters at all
	/**
	 * Reset the filters to default state or fallback to to clear everything if no default exist for the given record set and view context.
	 * @param {Event} pEvent - The DOM event that triggered the search
	 * @param {string} pRecordSet - The record set being filtered
	 * @param {string} pViewContext - The view context for the filter (ex. List, Dashboard)
	 */
	handleReset(pEvent, pRecordSet, pViewContext)
	{
		if (pEvent) pEvent.preventDefault();
		this.bumpRenderEpoch();
		this.pict.providers.FilterDataProvider.removeLastUsedFilterExperience(pRecordSet, pViewContext);
		this.pict.log.info(`Clearing filters for record set: ${pRecordSet} in view context: ${pViewContext}`);
		// Apply default filter experience if it exists, otherwise just clear
		const tmpDefaultFilterExperience = this.pict.providers.FilterDataProvider.getDefaultFilterExperience(pRecordSet, pViewContext);
		if (tmpDefaultFilterExperience)
		{
			this.pict.log.info(`Applying default filter experience for record set: ${pRecordSet} in view context: ${pViewContext}`);
			this.pict.providers.FilterDataProvider.applyExpectedFilterExperience(pRecordSet, pViewContext, tmpDefaultFilterExperience.FilterExperienceHash, false);
			this.pict.providers.FilterDataProvider.filterExperienceModifiedFromURLHash = false;
		}
		else 
		{
			this.handleClear(pEvent, pRecordSet, pViewContext);
		}
	}

	/**
	 * @param {Event} pEvent - The DOM event that triggered the search
	 * @param {string} pRecordSet - The record set being filtered
	 * @param {string} pViewContext - The view context for the filter (ex. List, Dashboard)
	 * @returns {boolean} - Always returns false to prevent default action
	*/
	handleManage(pEvent, pRecordSet, pViewContext)
	{
		if (pEvent) pEvent.preventDefault();
		this.pict.log.info(`Managing filters for record set: ${pRecordSet} in view context: ${pViewContext}`);
		this.pict.views.FilterPersistenceView.openFilterPersistenceUI(pRecordSet, pViewContext);
		return false;
	}

	/**
	 * @param {Event} pEvent - The DOM event that triggered the search
	 * @param {string} pRecordSet - The record set being filtered
	 * @param {string} pViewContext - The view context for the filter (ex. List, Dashboard)
	 */
	toggleAddFilterPopover(pEvent, pRecordSet, pViewContext)
	{
		if (pEvent) { pEvent.preventDefault(); }
		if (this._addFilterOpen)
		{
			return this.closeAddFilterPopover();
		}
		this._addFilterOpen = true;
		this._addFilterRecordSet = pRecordSet;
		this._addFilterViewContext = pViewContext;
		this._addFilterSearch = '';
		this._addFilterExpandedKey = null;
		this._buildAddFilterFields(pRecordSet);
		this.render('PRSP_AddFilter_Popover', undefined, { RecordSet: pRecordSet, ViewContext: pViewContext });
		this._paintAddFilterOpenState();
	}

	/** Close the add-filter popover. */
	closeAddFilterPopover()
	{
		this._addFilterOpen = false;
		this._addFilterExpandedKey = null;
		this._paintAddFilterOpenState();
	}

	/**
	 * Filter the add-filter field list by a search term, re-rendering only the list so the
	 * search input keeps focus.
	 * @param {string} pValue - The search term.
	 */
	searchAddFilter(pValue)
	{
		this._addFilterSearch = pValue || '';
		this._buildAddFilterFields(this._addFilterRecordSet);
		this.render('PRSP_AddFilter_List', undefined, { RecordSet: this._addFilterRecordSet, ViewContext: this._addFilterViewContext });
	}

	/**
	 * Expand or collapse a field's available clauses in the add-filter popover.
	 * @param {string} pFilterKey - The field whose clauses to toggle.
	 */
	toggleAddFilterField(pFilterKey)
	{
		this._addFilterExpandedKey = (this._addFilterExpandedKey === pFilterKey) ? null : pFilterKey;
		this._buildAddFilterFields(this._addFilterRecordSet);
		this.render('PRSP_AddFilter_List', undefined, { RecordSet: this._addFilterRecordSet, ViewContext: this._addFilterViewContext });
	}

	/**
	 * (Re)build the add-filter popover's field list into AppData from the record set's filter
	 * schema, honouring the current search term and the expanded field.
	 * @param {string} pRecordSet - The record set whose filter schema to read.
	 */
	_buildAddFilterFields(pRecordSet)
	{
		const tmpProvider = this.pict.providers[`RSP-Provider-${pRecordSet}`];
		const tmpSchema = (tmpProvider && typeof tmpProvider.getFilterSchema === 'function') ? tmpProvider.getFilterSchema() : {};
		const tmpRecordSetConfig = this.pict.PictSectionRecordSet?.recordSetProviderConfigurations?.[pRecordSet] || {};
		const tmpBlacklist = [].concat(this.filterFieldBlacklist || [], Array.isArray(tmpRecordSetConfig.FilterFieldBlacklist) ? tmpRecordSetConfig.FilterFieldBlacklist : []);
		const tmpSearch = (this._addFilterSearch || '').toLowerCase();
		const tmpFields = Object.values(tmpSchema)
			.filter((pField) => Array.isArray(pField.AvailableClauses) && pField.AvailableClauses.length > 0)
			.filter((pField) => !tmpBlacklist.includes(pField.FilterKey))
			.filter((pField) => !tmpSearch || String(pField.DisplayName || pField.FilterKey).toLowerCase().includes(tmpSearch))
			.sort((pA, pB) => String(pA.DisplayName || pA.FilterKey).localeCompare(String(pB.DisplayName || pB.FilterKey)))
			.map((pField) =>
			{
				const tmpExpanded = (pField.FilterKey === this._addFilterExpandedKey);
				return {
					FilterKey: pField.FilterKey,
					DisplayName: pField.DisplayName || pField.FilterKey,
					ExpandedClass: tmpExpanded ? 'is-expanded' : '',
					ClausesToShow: tmpExpanded ? pField.AvailableClauses : [],
				};
			});
		this.pict.AppData.PRSPAddFilter =
		{
			RecordSet: pRecordSet,
			ViewContext: this._addFilterViewContext,
			Search: this._addFilterSearch || '',
			IsEmpty: tmpFields.length === 0,
			Fields: tmpFields,
		};
	}

	/** Reflect the add-filter popover's open/closed state on its container element. */
	_paintAddFilterOpenState()
	{
		const tmpPopover = document.getElementById('PRSP_AddFilter_Popover');
		if (!tmpPopover) { return; }
		if (this._addFilterOpen)
		{
			this._portalAddFilterPopover(tmpPopover);
			tmpPopover.classList.add('open');
			this._positionAddFilterPopover(tmpPopover);
		}
		else
		{
			tmpPopover.classList.remove('open');
			this._restoreAddFilterPopover(tmpPopover);
		}
	}

	/**
	 * Move the add-filter popover to <body>, so no ancestor overflow:hidden can clip it, carrying the
	 * resolved theme tokens with it. Same approach as pict-section-picker's _portalPop.
	 *
	 * @param {HTMLElement} pPopover - the #PRSP_AddFilter_Popover element.
	 */
	_portalAddFilterPopover(pPopover)
	{
		this._sweepPortaledAddFilterPopover(pPopover);
		if (pPopover.parentElement === document.body) { return; }
		const tmpTrigger = document.getElementById('PRSP_Filter_Button_Add');
		const tmpComputed = (tmpTrigger && typeof window.getComputedStyle === 'function') ? window.getComputedStyle(tmpTrigger) : null;
		document.body.appendChild(pPopover);
		if (tmpComputed)
		{
			_ADD_FILTER_THEME_TOKENS.forEach((pToken) =>
			{
				const tmpValue = tmpComputed.getPropertyValue(pToken);
				if (tmpValue && tmpValue.trim() !== '') { pPopover.style.setProperty(pToken, tmpValue.trim()); }
			});
		}
	}

	/**
	 * Return a closed popover to its slot beside the trigger and drop everything the portal wrote. If a
	 * re-render already put a fresh popover in the slot, the portaled one is stale and is removed.
	 *
	 * @param {HTMLElement} pPopover - the #PRSP_AddFilter_Popover element.
	 */
	_restoreAddFilterPopover(pPopover)
	{
		if (pPopover.parentElement === document.body)
		{
			const tmpSlot = document.querySelector('.prsp-filters-add');
			if (!tmpSlot || tmpSlot.querySelector('.prsp-addfilter-pop'))
			{
				pPopover.remove();
				return;
			}
			tmpSlot.appendChild(pPopover);
		}
		pPopover.style.top = '';
		pPopover.style.left = '';
		_ADD_FILTER_THEME_TOKENS.forEach((pToken) => pPopover.style.removeProperty(pToken));
		const tmpPanel = /** @type {HTMLElement} */ (pPopover.querySelector('.prsp-addfilter-panel'));
		if (tmpPanel) { tmpPanel.style.maxHeight = ''; }
	}

	/**
	 * Remove any add-filter popover left on <body> by an earlier open, except the one to keep.
	 *
	 * @param {HTMLElement|null} pKeep - the popover to keep, or null to remove them all.
	 */
	_sweepPortaledAddFilterPopover(pKeep)
	{
		if (typeof document === 'undefined') { return; }
		document.querySelectorAll('body > [id="PRSP_AddFilter_Popover"]').forEach((pNode) =>
		{
			if (pNode !== pKeep) { pNode.remove(); }
		});
	}

	/**
	 * Place the portaled add-filter popover against its trigger in document coordinates (viewport rect
	 * plus scroll), flipping above when there's more room there. Being absolute on <body>, it then moves
	 * with the page like its trigger, so one placement per open is enough.
	 *
	 * @param {HTMLElement} pPopover - the #PRSP_AddFilter_Popover element (already display:block).
	 */
	_positionAddFilterPopover(pPopover)
	{
		const tmpTrigger = document.getElementById('PRSP_Filter_Button_Add');
		if (!tmpTrigger) { return; }
		const tmpPanel = /** @type {HTMLElement} */ (pPopover.querySelector('.prsp-addfilter-panel'));
		const tmpRect = tmpTrigger.getBoundingClientRect();
		const tmpGap = 6;
		const tmpMargin = 8;
		const tmpVH = window.innerHeight;
		const tmpVW = window.innerWidth;
		const tmpScrollX = window.scrollX || 0;
		const tmpScrollY = window.scrollY || 0;
		const tmpWidth = pPopover.offsetWidth || 300;
		pPopover.style.left = `${Math.round(Math.max(tmpMargin, Math.min(tmpRect.left, tmpVW - tmpWidth - tmpMargin)) + tmpScrollX)}px`;
		const tmpSpaceBelow = tmpVH - tmpRect.bottom - tmpGap - tmpMargin;
		const tmpSpaceAbove = tmpRect.top - tmpGap - tmpMargin;
		// Prefer the natural downward direction; only flip above when the room below is genuinely cramped.
		if (tmpSpaceBelow >= 220 || tmpSpaceBelow >= tmpSpaceAbove)
		{
			if (tmpPanel) { tmpPanel.style.maxHeight = `${Math.max(160, Math.min(tmpSpaceBelow, 460))}px`; }
			pPopover.style.top = `${Math.round(tmpRect.bottom + tmpGap + tmpScrollY)}px`;
		}
		else
		{
			// Measured after the max-height is set; no transform, which would re-anchor the fixed backdrop.
			if (tmpPanel) { tmpPanel.style.maxHeight = `${Math.max(160, Math.min(tmpSpaceAbove, 460))}px`; }
			pPopover.style.top = `${Math.round(tmpRect.top - tmpGap - pPopover.offsetHeight + tmpScrollY)}px`;
		}
	}

	/**
	 * @param {Event} pEvent - The DOM event that triggered the search
	 * @param {string} pRecordSet - The record set being filtered
	 * @param {string} pViewContext - The view context for the filter (ex. List, Dashboard)
	 * @param {string} pFilterKey - The key of the filter to add
	 * @param {string} pClauseKey - The key of the clause to add
	 */
	addFilter(pEvent, pRecordSet, pViewContext, pFilterKey, pClauseKey)
	{
		if (pEvent) pEvent.preventDefault();
		this.bumpRenderEpoch();
		this.pict.log.info(`Adding filter: ${pFilterKey} with clause: ${pClauseKey} to record set: ${pRecordSet} in view context: ${pViewContext}`);
		this.pict.providers[`RSP-Provider-${pRecordSet}`].addFilterClause(pFilterKey, pClauseKey);
		//FIXME: we need the record from the original render here but no longer have it...
		this.render(undefined, undefined, { RecordSet: pRecordSet, ViewContext: pViewContext });
		if (this.addFilterCallback) this.addFilterCallback();
	}

	/**
	 * @param {Event} pEvent - The DOM event that triggered the search
	 * @param {string} pRecordSet - The record set being filtered
	 * @param {string} pViewContext - The view context for the filter (ex. List, Dashboard)
	 * @param {string} pSpecificFilterKey - The key of the specific filter to remove
	 */
	removeFilter(pEvent, pRecordSet, pViewContext, pSpecificFilterKey)
	{
		if (pEvent) pEvent.preventDefault();
		this.bumpRenderEpoch();
		this.pict.log.info(`Removing filter: ${pSpecificFilterKey} from record set: ${pRecordSet} in view context: ${pViewContext}`);
		this.pict.providers[`RSP-Provider-${pRecordSet}`].removeFilterClause(pSpecificFilterKey);
		//FIXME: we need the record from the original render here but no longer have it...
		this.render(undefined, undefined, { RecordSet: pRecordSet, ViewContext: pViewContext });
		if (this.removeFilterCallback) this.removeFilterCallback();
	}

	/**
	 * Gets the filter schema for the given record set.
	 * @param {string} pRecordSet - The record set to get the filter schema for
	 * @return {Array<any>} - The filter schema for the given record set
	 */
	getFilterSchema(pRecordSet)
	{
		const tmpRecordsetProvider = this.pict.providers['RSP-Provider-' + pRecordSet];
		return Object.values(tmpRecordsetProvider.getFilterSchema()).flatMap((pFilter) => pFilter.AvailableClauses || []);
	}

	/**
	 * Lifecycle hook that triggers before the view is rendered. The consolidated filter
	 * control's markup is owned by this module now, so re-assert its templates here — this
	 * neutralizes any host/server template override that previously replaced the filter UI,
	 * letting apps brand the control via CSS (theme tokens) rather than by swapping markup.
	 *
	 * @param {import('pict-view').Renderable} pRenderable - The renderable about to be rendered.
	 */
	onBeforeRender(pRenderable)
	{
		// Re-assert ONLY the consolidated-control chrome (the wrapper, search row, filter toggle +
		// Search button, the Filter Experiences container, and Clear/Reset/Apply) so the module owns
		// that markup. Deliberately NOT the add-filter dropdown or per-clause templates: host apps
		// (e.g. Headlight) layer their own styled add-filter popover and clause UI on top, and
		// re-asserting those clobbers them — re-exposing bare native <select> dropdowns and a dead
		// remove button. Those host overrides register at init and must survive each re-render.
		const tmpChromeTemplateHashes =
		[
			'PRSP-SUBSET-Filters-Template',
			'PRSP-SUBSET-Filters-Template-Input-Fieldset',
			'PRSP-SUBSET-Filters-Template-Button-Fieldset',
			'PRSP-SUBSET-Filters-Template-ManageFilters-Fieldset',
			'PRSP-SUBSET-Filters-Template-DrawerActions-Fieldset'
		];
		if (this.pict.TemplateProvider && Array.isArray(_DEFAULT_CONFIGURATION_SUBSET_Filter.Templates))
		{
			for (const tmpTemplateHash of tmpChromeTemplateHashes)
			{
				const tmpTemplate = _DEFAULT_CONFIGURATION_SUBSET_Filter.Templates.find((pTemplate) => pTemplate.Hash === tmpTemplateHash);
				if (tmpTemplate)
				{
					this.pict.TemplateProvider.addTemplate(tmpTemplate.Hash, tmpTemplate.Template);
				}
			}
		}
		return super.onBeforeRender(pRenderable);
	}

	/**
	 * Lifecycle hook that triggers after the view is rendered.
	 * @param {import('pict-view').Renderable} pRenderable - The renderable that was rendered.
	 */
	onAfterRender(pRenderable)
	{
		const res = super.onAfterRender(pRenderable);
		// Add-filter popover sub-renders (the panel + its list) only repaint that widget — skip the
		// heavy post-render pass below and just keep the open/closed class in sync.
		if (pRenderable?.RenderableHash === 'PRSP_AddFilter_Popover' || pRenderable?.RenderableHash === 'PRSP_AddFilter_List')
		{
			this._paintAddFilterOpenState();
			return res;
		}
		// Any full re-render rebuilds the add-filter slot, so the popover is closed — reset its state.
		this._addFilterOpen = false;
		this._sweepPortaledAddFilterPopover(null);
		this.onMarshalToView();

		// NOTE: This is where we ensure the filter experience is applied after a render.
		const tmpRouteUrl = this.pict.providers.PictRouter?.router?.current[0]?.url || this.pict.providers.PictRouter?.router?.current[0]?.hashString;
		const tmpRecordSet = tmpRouteUrl?.split?.('PSRS/')?.[1]?.split?.('/')?.[0];
		const tmpViewContext = tmpRouteUrl?.split?.('PSRS/')?.[1]?.split?.('/')?.[1];
		if (tmpRecordSet && tmpViewContext)
		{
			this.pict.providers.FilterDataProvider.applyExpectedFilterExperience(tmpRecordSet, tmpViewContext);
		}

		// Consolidated filter control: whenever the search row is in the DOM, refresh the
		// search box, the filters icon/count + drawer state, and surface the saved Filter
		// Experiences dropdown in the drawer. (Guarded on the DOM element rather than the
		// renderable hash because the list embeds this view via {~FV:~}.)
		if (document.getElementById('PRSP_Filter_Icon'))
		{
			let tmpFilterRecordSet = tmpRecordSet;
			// The bar writes this name into scripts. In a route of the app's own it can be any text. An & can stay where it begins no &quot;.
			let tmpFilterViewContext = (tmpViewContext || '').split(/&(?!#|\w+;|amp|gt|lt|quot)/i).map((pPart) => plainText(pPart)).join('&') || 'List';
			if (!tmpFilterRecordSet && this.pict.Bundle && this.pict.Bundle._ActiveFilterState)
			{
				tmpFilterRecordSet = Object.keys(this.pict.Bundle._ActiveFilterState)[0];
			}
			if (tmpFilterRecordSet)
			{
				this._paintFilterControls(tmpFilterRecordSet);
				this._renderQuickFilters(tmpFilterRecordSet, tmpFilterViewContext);
				this._renderShowDeletedControl(tmpFilterRecordSet, tmpFilterViewContext);
				// (Re)render the experiences dropdown only when its container is empty — i.e. on
				// a fresh filter render — not on every sub-render (add-filter dropdown, etc.).
				const tmpExpContainer = document.getElementById('FilterPersistenceView-Container');
				if (this.pict.views.FilterPersistenceView && tmpExpContainer && !tmpExpContainer.querySelector('#FilterPersistenceView-Content'))
				{
					this.pict.views.FilterPersistenceView.initializeFilterPersistenceViewUI(tmpFilterRecordSet, tmpFilterViewContext);
				}
			}
			if (this.pict.CSSMap && typeof this.pict.CSSMap.injectCSS === 'function') { this.pict.CSSMap.injectCSS(); }
		}

		return res;
	}

	/**
	 * Encodes the filter experience to a string.
	 *
	 * The page remembers what it has encoded, the last 200 of them. So filters that it finds in its address again, after a search, with the
	 * Back button or for a saved filter, are not from a link. What a filter looks for goes into the address as it was in the link, and the page
	 * remembers such a text, which has to get its look-alikes again.
	 *
	 * @param {Record<string, any>} pExperience - The filter experience to serialize.
	 * @return {Promise<string>} - The serialized filter experience as a string.
	 */
	async serializeFilterExperience(pExperience)
	{
		if (!pExperience || typeof pExperience !== 'object')
		{
			return '';
		}
		const tmpExperience = JSON.parse(JSON.stringify(pExperience));
		/** @type {Array<Set<string>>} */
		const tmpLinkedTexts = [];
		for (const tmpClause of tmpExperience)
		{
			//FIXME: avoiding saving search results to the URL but this pattern isn't ideal
			delete tmpClause.SearchResults;
			delete tmpClause.SearchResultsOffset;
			delete tmpClause.LoadMoreEnabled;
			if (!isFilter(tmpClause))
			{
				continue;
			}
			const tmpTexts = new Set();
			const fOriginal = (pText) =>
			{
				const tmpText = originalText(pText);
				if (tmpText !== pText)
				{
					tmpTexts.add(tmpText);
				}
				return tmpText;
			};
			_FILTER_VALUES.filter((pKey) => pKey in tmpClause).forEach((pKey) => { tmpClause[pKey] = mapTexts(tmpClause[pKey], fOriginal, fOriginal); });
			tmpLinkedTexts.push(tmpTexts);
		}
		const tmpEncoded = this.encode(await this.compress(JSON.stringify(tmpExperience)));
		this._ownExperiences.delete(tmpEncoded);
		this._ownExperiences.set(tmpEncoded, tmpLinkedTexts);
		if (this._ownExperiences.size > 200)
		{
			this._ownExperiences.delete(this._ownExperiences.keys().next().value);
		}
		return tmpEncoded;
	}

	/**
	 * Decodes the filter experience from a string.
	 *
	 * The filters of a link are checked, see _checkLinkedFilters().
	 *
	 * @param {string} pExperience - The serialized filter experience as a string.
	 * @param {string} [pRecordSet] - The record set it is for.
	 * @return {Promise<Record<string, any>>} - The filters.
	 */
	async deserializeFilterExperience(pExperience, pRecordSet)
	{
		if (!pExperience || typeof pExperience !== 'string')
		{
			//TODO: if the default filters expand, how we wanna handle that?
			return null;
		}
		const tmpExperience = JSON.parse(await this.decompress(new Uint8Array(this.decode(pExperience))));
		return this._checkLinkedFilters(tmpExperience, pRecordSet, this._ownExperiences.get(pExperience));
	}

	/**
	 * Turn on the filters of the address that a page is opened with, in the place of those that are on.
	 *
	 * They are checked first, which can take a while. When somebody has opened another address for the record set by then, the filters of that one
	 * stay on.
	 *
	 * @param {string} pExperience - The serialized filter experience as a string.
	 * @param {string} pRecordSet - The record set it is for.
	 * @return {Promise<void>}
	 */
	async applyFilterExperience(pExperience, pRecordSet)
	{
		const tmpCount = ++this._experienceCount;
		const tmpClauses = await this.deserializeFilterExperience(pExperience, pRecordSet);
		if (!tmpClauses || (this._lastExperiences.get(pRecordSet) > tmpCount))
		{
			return;
		}
		this._lastExperiences.set(pRecordSet, tmpCount);
		this.pict.manifest.setValueByHash(this.pict.Bundle, `_ActiveFilterState[${ pRecordSet }].FilterClauses`, tmpClauses);
	}

	/**
	 * The filters in an address. Anybody can make a link, and a filter in it is more than what to look for: it brings its label, the template
	 * that shows a chosen record, the input for its value.
	 *
	 * Everything that the app has in a filter of its own stays as the link has it. A template, an input or an address that the app does not
	 * have is not taken from a link: the filter gets the one that it has in the app now. Any other setting loses the characters that could be
	 * markup, a script or a template. In a label they become others that look like them.
	 *
	 * What to look for can be any text. Where it could be more than a text, it gets look-alikes, see linkedText().
	 *
	 * @param {any} pClauses - The filters.
	 * @param {string} [pRecordSet] - The record set they are for.
	 * @param {Array<Set<string>>} [pLinkedTexts] - For an address that this page has made: the texts from a link that each of its filters looks for.
	 * @return {Promise<Array<Record<string, any>>>}
	 */
	async _checkLinkedFilters(pClauses, pRecordSet, pLinkedTexts)
	{
		const tmpIsOptedIn = isOptedIn(this.pict, 'RecordSetEscapeText');
		if (!pClauses && !tmpIsOptedIn)
		{
			return pClauses;
		}
		/** @type {Array<Record<string, any>>} */
		let tmpClauses = [].concat(pClauses).filter(isFilter);
		// The page works on copies of a filter, and a copy would inherit whatever a link has under this name.
		tmpClauses.forEach((pClause) => { delete pClause['__proto__']; });
		const tmpRecordSet = pRecordSet || tmpClauses.map((pClause) => pClause.RecordSet).find((pName) => this.pict.providers[`RSP-Provider-${ pName }`]);
		if (tmpIsOptedIn)
		{
			await this._loadFilterSchema(tmpRecordSet);
		}
		// This page takes its own addresses as they are, except for the texts of an earlier link. With the option on, it checks the settings as
		// well: the app's code can have put the text of a record into a label.
		if (!pLinkedTexts || pLinkedTexts.some((pTexts) => pTexts.size) || tmpIsOptedIn)
		{
			let tmpChecked = this._checkFilters(tmpClauses, tmpRecordSet, pLinkedTexts);
			if (tmpChecked.NeedsSchema && !tmpIsOptedIn)
			{
				// Most links are done by now, and their page need not wait. This one has something that a filter of the app's could have too.
				await this._loadFilterSchema(tmpRecordSet);
				tmpChecked = this._checkFilters(tmpClauses, tmpRecordSet, pLinkedTexts);
			}
			tmpClauses = tmpChecked.Clauses;
		}
		if (tmpIsOptedIn && pRecordSet)
		{
			tmpClauses.filter((pClause) => pClause.RecordSet).forEach((pClause) => { pClause.RecordSet = pRecordSet; });
		}
		return tmpClauses;
	}

	/**
	 * Load the schema of a record set. Most of the app's filters are made from it.
	 *
	 * @param {string} pRecordSet - The record set.
	 * @return {Promise<void>}
	 */
	async _loadFilterSchema(pRecordSet)
	{
		const tmpProvider = this.pict.providers[`RSP-Provider-${ pRecordSet }`];
		try
		{
			await tmpProvider?.getRecordSchema?.();
			if (tmpProvider)
			{
				this._loadedProviders.add(tmpProvider);
			}
		}
		catch (pError)
		{
			this.pict.log.warn(`[PRSP-Filters] The filters of a link are checked without the schema of [${ pRecordSet }]: ${ pError?.message || pError }`);
		}
	}

	/**
	 * Check the filters of a link against those that the app has now.
	 *
	 * @param {Array<Record<string, any>>} pClauses - The filters of the link.
	 * @param {string} pRecordSet - The record set they are for.
	 * @param {Array<Set<string>>} [pLinkedTexts] - For filters of this page: the texts from a link that each of them looks for.
	 * @return {{ Clauses: Array<Record<string, any>>, NeedsSchema: boolean }} The filters to use, and whether that could be different once the
	 *     schema of the record set is there.
	 */
	_checkFilters(pClauses, pRecordSet, pLinkedTexts)
	{
		const tmpOwn = this._getOwnFilterSettings(pRecordSet);
		const tmpCheckSettings = !pLinkedTexts || isOptedIn(this.pict, 'RecordSetEscapeText');
		let tmpNeedsSchema = false;
		const tmpClauses = pClauses.map((pClause, pIndex) =>
		{
			// For a type without a view, the page shows the whole filter, with the names of its settings.
			const tmpClause = Object.fromEntries(Object.entries(pClause).filter(([ pName, pValue ]) =>
			{
				const tmpStays = !tmpCheckSettings || (plainText(pName) === pName) || tmpOwn.Settings.has(settingText(pName, pValue));
				tmpNeedsSchema = tmpNeedsSchema || !tmpStays;
				return tmpStays;
			}));
			if (tmpCheckSettings && ('PictForm' in tmpClause))
			{
				tmpClause.PictForm = this._checkFormNotes(tmpClause.PictForm, `_ActiveFilterState[${ pRecordSet }].FilterClauses[${ pIndex }].`);
			}
			for (const [ tmpKey, tmpValue ] of (tmpCheckSettings ? Object.entries(tmpClause) : []))
			{
				if (_FILTER_VALUES.includes(tmpKey) || tmpOwn.Settings.has(settingText(tmpKey, tmpValue)))
				{
					continue;
				}
				const tmpNewValue = this._checkSetting(pClause, tmpKey, pRecordSet, tmpOwn.Clauses);
				// A template that could be taken as it is counts too: the app can have another one for this filter.
				tmpNeedsSchema = tmpNeedsSchema || (settingText(tmpKey, tmpNewValue) !== settingText(tmpKey, tmpValue)) || (!!tmpValue && _FILTER_APP_SETTINGS.test(tmpKey));
				tmpClause[tmpKey] = tmpNewValue;
				if (tmpNewValue === undefined)
				{
					delete tmpClause[tmpKey];
				}
			}
			const tmpIsNumber = this._isNumberFilter(tmpClause, tmpOwn);
			for (const tmpKey of _FILTER_VALUES.filter((pKey) => pKey in tmpClause))
			{
				const fCheckText = (pText, pKind) =>
				{
					const tmpIsOwn = [ pKind, `${ pKind } ${ tmpKey } ${ tmpIsNumber }` ].some((pUse) => tmpOwn.Values.has(settingText(pUse, pText)));
					if (tmpIsOwn || (pLinkedTexts && !pLinkedTexts[pIndex].has(pText)))
					{
						return pText;
					}
					const tmpText = linkedText(tmpIsNumber ? plainNumber(pText) : pText, pKind === 'name');
					// With the schema, a view that no filter of the app's has can turn out to be one for numbers.
					tmpNeedsSchema = tmpNeedsSchema || (tmpText !== pText) || ((tmpIsNumber === undefined) && (plainNumber(pText) !== pText));
					return tmpText;
				};
				tmpClause[tmpKey] = mapTexts(tmpClause[tmpKey], (pText) => fCheckText(pText, 'text'), (pName) => fCheckText(pName, 'name'));
			}
			return tmpClause;
		});
		return { Clauses: tmpClauses, NeedsSchema: tmpNeedsSchema };
	}

	/**
	 * The PictForm of a filter in a link. The notes of pict-section-form in it say where the input writes, so they stay only when that is in this
	 * filter. Without them, pict-section-form makes them again.
	 *
	 * @param {any} pForm - The PictForm.
	 * @param {string} pPlace - The address of the filter, with the . after it.
	 * @return {any} The same, or a copy without the notes.
	 */
	_checkFormNotes(pForm, pPlace)
	{
		if (!pForm || (typeof pForm !== 'object'))
		{
			return pForm;
		}
		const { InformaryDataAddress: tmpAddress, GroupIndex: tmpGroup, Row: tmpRow, InputIndex: tmpInput = 0 } = pForm;
		// The name of the record set can be in backticks there.
		const tmpPlace = (typeof tmpAddress === 'string') ? tmpAddress.replace(/\[`|`\]/g, (pBracket) => pBracket.replace('`', '')) : '';
		const tmpValuePlace = tmpPlace.slice(pPlace.length);
		// Every object has something under a name like "__proto__", which all of them share.
		if (tmpPlace.startsWith(pPlace) && _FILTER_VALUE_PLACE.test(tmpValuePlace) && !tmpValuePlace.split('.').some((pName) => pName in {})
			&& (tmpGroup === 0) && (tmpRow === 0) && Number.isInteger(tmpInput))
		{
			return pForm;
		}
		return Object.fromEntries(Object.entries(pForm).filter(([ pName ]) => !_FILTER_FORM_NOTES.includes(pName)));
	}

	/**
	 * What the app has in its filters for a record set: in those it is configured with, and in those that are on. Its code can have made one of
	 * these, or somebody has added it here. When it came with an earlier link, it was checked then.
	 *
	 * @param {string} pRecordSet - The record set.
	 * @return {{ Clauses: Array<Record<string, any>>, Settings: Set<string>, Values: Set<string>, getAllClauses: () => Array<Record<string, any>> }}
	 *     The configured filters, each setting of all filters, and each text in what they look for. A text counts only as what it is there, a text or
	 *     the name of a field. One of a filter that is on counts only for the same setting of a filter that looks for the same, too: it can be from an
	 *     earlier link, and is no date then. The last one gives the configured filters of all record sets. Those that are made from a schema are
	 *     missing where it is not there yet.
	 */
	_getOwnFilterSettings(pRecordSet)
	{
		const tmpProvider = this.pict.providers[`RSP-Provider-${ pRecordSet }`];
		const fHasSchema = (pProvider) => !!pProvider?._Schema || this._loadedProviders.has(pProvider);
		const fAsk = (pMethod, pProvider, ...pParameters) =>
		{
			try
			{
				return pProvider?.[pMethod]?.(...pParameters);
			}
			catch (pError)
			{
				this.pict.log.trace(`[PRSP-Filters] The filters of a link are checked without ${ pMethod }() of [${ pProvider.options?.RecordSet }]: ${ pError?.message || pError }`);
				return undefined;
			}
		};
		/** @type {(pProvider: any) => Array<Record<string, any>>} */
		const fGetConfiguredClauses = (pProvider) => (fAsk('getConfiguredFilterClauses', pProvider, fHasSchema(pProvider))
			|| Object.values((fHasSchema(pProvider) && fAsk('getFilterSchema', pProvider)) || {}).flatMap((pField) => pField?.AvailableClauses)).filter(Boolean);
		const tmpConfiguredClauses = fGetConfiguredClauses(tmpProvider);
		/** @type {Array<Record<string, any>>} */
		const tmpActiveClauses = [].concat(this.pict.Bundle._ActiveFilterState?.[pRecordSet]?.FilterClauses).filter(Boolean);
		// The provider makes the key of a quick filter from the name of its field, so that key is in no filter of the configuration.
		const tmpFields = (fHasSchema(tmpProvider) && fAsk('getFilterSchemaKeys', tmpProvider)) || [];
		const tmpSettings = new Set(tmpFields.map((pField) => settingText('QuickFilterKey', `Quick-${ pField }`)));
		// A filter can look for the records of another record set, which are at the address of that one.
		const tmpAllProviders = Object.keys(this.pict.providers).filter((pHash) => pHash.startsWith('RSP-Provider-')).map((pHash) => this.pict.providers[pHash]);
		tmpAllProviders.forEach((pProvider) => tmpSettings.add(settingText('URLPrefix', pProvider.options?.URLPrefix)));
		const tmpValues = new Set();
		const tmpOwn = { Clauses: tmpConfiguredClauses, Settings: tmpSettings, Values: tmpValues, getAllClauses: () => tmpAllProviders.flatMap(fGetConfiguredClauses) };
		for (const tmpClause of tmpActiveClauses.concat(tmpConfiguredClauses, fAsk('getStandardFilterTemplates', tmpProvider) || []))
		{
			const tmpIsActive = tmpActiveClauses.includes(tmpClause);
			const tmpIsNumber = tmpIsActive && this._isNumberFilter(tmpClause, tmpOwn);
			// A filter that has no label is given its display name as one.
			for (const [ tmpKey, tmpValue ] of Object.entries(Object.assign({}, tmpClause, { Label: tmpClause.Label || tmpClause.DisplayName })))
			{
				if (_FILTER_VALUES.includes(tmpKey))
				{
					for (const tmpKind of [ 'text', 'name' ])
					{
						textsOf(tmpValue, tmpKind).forEach((pText) => tmpValues.add(settingText(tmpIsActive ? `${ tmpKind } ${ tmpKey } ${ tmpIsNumber }` : tmpKind, pText)));
					}
				}
				else
				{
					tmpSettings.add(settingText(tmpKey, tmpValue));
				}
			}
		}
		return tmpOwn;
	}

	/**
	 * A setting of a filter in a link that no filter of the app's has like that: what it becomes.
	 *
	 * @param {Record<string, any>} pClause - The filter.
	 * @param {string} pKey - The setting.
	 * @param {string} pRecordSet - The record set of the page.
	 * @param {Array<Record<string, any>>} pConfiguredClauses - The filters that the app is configured with.
	 * @return {any} The value. Undefined when the filter is to be without that setting.
	 */
	_checkSetting(pClause, pKey, pRecordSet, pConfiguredClauses)
	{
		const tmpValue = pClause[pKey];
		if (_FILTER_LABELS.test(pKey))
		{
			return plainLabel(tmpValue);
		}
		if (pKey === 'Hash')
		{
			// It is a part of selectors, and "x, style" would be two of them. addFilterClause() makes it from the name of the column, which can have a
			// dot or brackets in it.
			const tmpHash = (tmpValue && (typeof tmpValue === 'object')) ? JSON.stringify(tmpValue) : tmpValue;
			return (typeof tmpHash === 'string') ? tmpHash.replace(/[^\w\u00A0-\uFFFF.:[\]-]/g, '_') : tmpHash;
		}
		if (!_FILTER_APP_SETTINGS.test(pKey))
		{
			// The pages look some of the names up as an address, and one with parentheses calls a function. pict puts some into the {~PJU:…^…~} tag
			// of a request.
			const tmpPattern = _FILTER_TABLES.test(pKey) ? /[()^/:]/g : /[()^]/g;
			const tmpName = mapTexts(plainText(tmpValue), (pText) => pText.replace(tmpPattern, ''));
			return ((pKey === 'RecordSet') && pRecordSet && !this.pict.providers[`RSP-Provider-${ tmpName }`]) ? pRecordSet : tmpName;
		}
		if (((tmpValue === null) || (tmpValue === '')) && !isOptedIn(this.pict, 'RecordSetEscapeText'))
		{
			return tmpValue;
		}
		const tmpDefinition = pClause.ClauseKey && pConfiguredClauses.find((pOwnClause) => (pOwnClause.FilterKey === pClause.FilterKey) && (pOwnClause.ClauseKey === pClause.ClauseKey));
		if (tmpDefinition?.[pKey] !== undefined)
		{
			return JSON.parse(JSON.stringify(tmpDefinition[pKey]));
		}
		// Without this, a filter that only the app's code adds would not show the names of its chosen records after a reload. A search box shows
		// the whole of what the second one gives as text.
		if (tmpValue && (typeof tmpValue === 'string') && !/[<>"'`&\\{}]/.test(tmpValue.replace(_FILTER_COLUMN_TAGS, '')))
		{
			return { ExternalRecordDisplayTemplate: tmpValue.replace(/\{~D:/g, '{~PRSP-Text:D:'), EntityListEntryTemplate: tmpValue }[pKey];
		}
		return undefined;
	}

	/**
	 * Whether a filter looks for a date, a number or a yes or no. One with a view of the app's own does when all filters of the app's with that
	 * view do.
	 *
	 * @param {Record<string, any>} pClause - The filter.
	 * @param {{ Clauses: Array<Record<string, any>>, getAllClauses: () => Array<Record<string, any>> }} pOwn - The filters that the app is
	 *     configured with for this record set, and for all of them.
	 * @return {boolean|undefined} Undefined for a view that no filter of the app's has. The app can make one from the schema.
	 */
	_isNumberFilter(pClause, pOwn)
	{
		if (_FILTER_NUMBER_TYPES.test(pClause.Type) || _FILTER_NUMBER_TYPES.test(pClause.FilterRenderType))
		{
			return true;
		}
		const tmpViewHash = filterViewHash(this.pict, pClause);
		if (Object.keys(require('./filters')).some((pType) => tmpViewHash === `PRSP-FilterType-${ pType }`))
		{
			return false;
		}
		// The CustomFilterViewHash of an own filter can name a view that is there only since a link had a filter of that type.
		const fHasView = (pOwnClause) => [ pOwnClause, Object.assign({}, pOwnClause, { CustomFilterViewHash: undefined }) ].some((pView) => filterViewHash(this.pict, pView) === tmpViewHash);
		let tmpSameView = pOwn.Clauses.filter(fHasView);
		if (tmpSameView.length < 1)
		{
			// A link can name a view that only filters of other record sets have.
			tmpSameView = pOwn.getAllClauses().filter(fHasView);
		}
		return (tmpSameView.length > 0) ? tmpSameView.every((pOwnClause) => _FILTER_NUMBER_TYPES.test(pOwnClause.Type)) : undefined;
	}

	/**
	 * @param {string} string - The string to compress.
	 * @param {CompressionFormat} [encoding='gzip'] - The encoding to use for compression, defaults to 'gzip'.
	 * @return {Promise<ArrayBuffer>} - The compressed byte array.
	 */
	async compress(string, encoding = 'gzip')
	{
		const byteArray = new TextEncoder().encode(string);
		const cs = new CompressionStream(encoding);
		const writer = cs.writable.getWriter();
		writer.write(byteArray);
		writer.close();
		return new Response(cs.readable).arrayBuffer();
	}

	/**
	 * @param {Uint8Array} byteArray - The byte array to decompress.
	 * @param {CompressionFormat} [encoding='gzip'] - The encoding to use for compression, defaults to 'gzip'.
	 */
	async decompress(byteArray, encoding = 'gzip')
	{
		const cs = new DecompressionStream(encoding);
		const writer = cs.writable.getWriter();
		// @ts-ignore
		writer.write(byteArray);
		writer.close();
		return new Response(cs.readable).arrayBuffer().then((arrayBuffer) =>
		{
			return new TextDecoder().decode(arrayBuffer);
		});
	}

	/**
	 * @param {ArrayBuffer} arraybuffer - The ArrayBuffer to encode to Base64.
	 * @return {string} - The Base64 encoded string.
	 */
	encode(arraybuffer)
	{
		let bytes = new Uint8Array(arraybuffer),
			i,
			len = bytes.length,
			base64 = '';

		for (i = 0; i < len; i += 3)
		{
			base64 += this.chars[bytes[i] >> 2];
			base64 += this.chars[((bytes[i] & 3) << 4) | (bytes[i + 1] >> 4)];
			base64 += this.chars[((bytes[i + 1] & 15) << 2) | (bytes[i + 2] >> 6)];
			base64 += this.chars[bytes[i + 2] & 63];
		}

		if (len % 3 === 2)
		{
			base64 = base64.substring(0, base64.length - 1) + '=';
		}
		else if (len % 3 === 1)
		{
			base64 = base64.substring(0, base64.length - 2) + '==';
		}

		return base64;
	};

	/**
	 * @param {string} base64 - The Base64 encoded string to decode to an ArrayBuffer.
	 * @return {ArrayBuffer} - The decoded ArrayBuffer.
	 */
	decode(base64)
	{
		let bufferLength = base64.length * 0.75,
			len = base64.length,
			i,
			p = 0,
			encoded1,
			encoded2,
			encoded3,
			encoded4;

		if (base64[base64.length - 1] === '=')
		{
			bufferLength--;
			if (base64[base64.length - 2] === '=')
			{
				bufferLength--;
			}
		}

		const arraybuffer = new ArrayBuffer(bufferLength),
			bytes = new Uint8Array(arraybuffer);

		for (i = 0; i < len; i += 4)
		{
			encoded1 = this.lookup[base64.charCodeAt(i)];
			encoded2 = this.lookup[base64.charCodeAt(i + 1)];
			encoded3 = this.lookup[base64.charCodeAt(i + 2)];
			encoded4 = this.lookup[base64.charCodeAt(i + 3)];

			bytes[p++] = (encoded1 << 2) | (encoded2 >> 4);
			bytes[p++] = ((encoded2 & 15) << 4) | (encoded3 >> 2);
			bytes[p++] = ((encoded3 & 3) << 6) | (encoded4 & 63);
		}

		return arraybuffer;
	};
}

// Funnel icons for the filters toggle — outline when no filters are set, filled when set.
// currentColor so they follow the (themeable) toggle text color.
ViewRecordSetSUBSETFilters.FilterIconOutline = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 5.5h17l-6.6 7.8v4.7l-3.8 2v-6.7z"/></svg>';
ViewRecordSetSUBSETFilters.FilterIconFilled = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.5 5.5h17l-6.6 7.8v4.7l-3.8 2v-6.7z"/></svg>';

module.exports = ViewRecordSetSUBSETFilters;

module.exports.default_configuration = _DEFAULT_CONFIGURATION_SUBSET_Filter;

