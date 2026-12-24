const libFableServiceProviderBase = require('fable-serviceproviderbase');

const ViewDefinitionRecordSetErrorNotFound = require('../views/error/RecordSet-Error-NotFound.json');
const ViewRecordSetList = require('../views/list/RecordSet-List.js');
const ViewRecordSetRead = require('../views/read/RecordSet-Read.js');
const ViewRecordSetCreate = require('../views/create/RecordSet-Create.js');
const ViewRecordSetDashboard = require('../views/dashboard/RecordSet-Dashboard.js');
const ViewRecordSetAssociate = require('../views/associate/RecordSet-AssociateBulk.js');
const ViewRecordSetAssociateMatrix = require('../views/associate/RecordSet-AssociateMatrix.js');
const ViewRecordSetAssociateUnlink = require('../views/associate/RecordSet-AssociateUnlink.js');
const ViewRecordSetBulkDelete = require('../views/delete/RecordSet-BulkDelete.js');

//_Pict.addProvider('BooksProvider', { Entity: 'Book', URLPrefix: 'http://www.datadebase.com:8086/1.0/' }, require('../source/providers/RecordSet-RecordProvider-MeadowEndpoints.js'));
const ProviderBase = require('../providers/RecordSet-RecordProvider-Base.js');
const ProviderMeadowEndpoints = require('../providers/RecordSet-RecordProvider-MeadowEndpoints.js');

const ProviderLinkManager = require('../providers/RecordSet-Link-Manager.js');
const ProviderAssociationManager = require('../providers/RecordSet-AssociationManager.js');
const ProviderDependentManager = require('../providers/RecordSet-DependentManager.js');
const ProviderCardManager = require('../providers/RecordSet-CardManager.js');
const libProviderColumnData = require('../providers/Column-Data-Provider.js');

const ProviderRouter = require('../providers/RecordSet-Router.js');

/** @type {Record<string, any>} */
const _DEFAULT_CONFIGURATION =
	{
		DefaultMeadowURLPrefix: '/1.0/',
		// Field-decoration policy for the entity pickers this module builds (the association editors, the
		// entity quick-filters, and the bulk-delete replacement picker). Opt-in: a decorated picker grows a
		// ⚙ that lets a user pin an extra record column (e.g. VendorCode) onto each dropdown row, to tell
		// same-named records apart. `Global` decorates every entity; `Entities` keys it per entity (a value
		// of true / false, or an object { IgnoreFields:[…] }); `IgnoreFields` hides business-noise columns on
		// every decorated picker. Resolved per entity by resolveFieldDecoration(); the app overrides the
		// whole object via fable.settings.FieldDecoration.
		FieldDecoration: { Global: false, Entities: {}, IgnoreFields: [] }
	};

const libFormsTemplateProvider = require('pict-section-form').PictFormTemplateProvider;

const { isOptedIn, recordText, recordFieldText, textTemplate, addRecordTextTags } = require('../RecordSet-Options.js');

class RecordSetMetacontroller extends libFableServiceProviderBase
{
	constructor(pFable, pOptions, pServiceHash)
	{
		let tmpOptions = Object.assign({}, _DEFAULT_CONFIGURATION, pOptions);
		super(pFable, tmpOptions, pServiceHash);

		/** @type {import('pict') & { PictSectionRecordSet: any, addAndInstantiateSingletonService: (hash: string, options: any, prototype: any) => any, newManyfest: (rec: any) => any }} */
		this.fable;
		this.pict = this.fable;
		/** @type {any} */
		this.log;
		/** @type {any} */
		this.options;
		/** @type {string} */
		this.UUID;

		this.childViews = {
			list: null,
			create: null,
			read: null,
			dashboard: null
		};

		/** @type {Record<string, import('pict-provider')>} */
		this.recordSetProviders = {};
		/** @type {Record<string, Record<string, any>>} */
		this.recordSetProviderConfigurations = {};
		// An address can have any name as its record set. Every object has something under this one, which is no record set, and the pages
		// would write into it.
		Object.defineProperty(this.recordSetProviderConfigurations, '__proto__', { value: undefined });
		// The configurations of the record sets that came with an address.
		/** @type {WeakSet<Record<string, any>>} */
		this._ConfigurationsFromAddresses = new WeakSet();

		/** @type {Record<string, Record<string, any>>} */
		this.dashboardConfigurations = {};

		/** @type {Array<(pCapability: string) => Promise<boolean>>} */
		this.sessionProviders = [];

		/** @type {Record<string, Record<string, any>>} */
		this.manifestDefinitions = {};
		/** @type {Record<string, import('manyfest')>} */
		this.manifests = { Default: this.pict.manifest };

		this.has_initialized = false;

		//FIXME: this duplicates a behavior in pict-section-form - figure out how we want this coupled dependency to work.
		this.fable.addProviderSingleton('PictFormSectionDefaultTemplateProvider', libFormsTemplateProvider.default_configuration, libFormsTemplateProvider);

		addRecordTextTags(this.pict);

		// The cell of a column with no template of its own. What the record says is markup, unless the app has RecordSetEscapeText.
		this.pict.MetaTemplate.addPatternBoth('{~ProcessCell:', '~}', (pHash, pData) =>
		{
			const field = this.pict.resolveStateFromAddress(pHash, pData);
			return recordText(this.pict, this.pict.manifest.getValueByHash(pData.Payload, field));
		}, async (pHash, pData, fCallback) =>
		{
			const field = this.pict.resolveStateFromAddress(pHash, pData, fCallback);
			let value = this.pict.manifest.getValueByHash(pData.Payload, field);
			const IDPrefixes = ['Parent', 'Child', 'Creating', 'Updating', 'Deleting'];
			let sanitizedField = field;
			for (let p of IDPrefixes)
			{
				sanitizedField = sanitizedField.replace(`${ p }ID`, 'ID');
			}
			if (sanitizedField?.startsWith('ID'))
			{
				if (!value)
				{
					return fCallback(null, '');
				}
				const remote = field.split('ID')[1];
				// Capture the raw foreign-key id before `value` is overwritten with the resolved name —
				// a registered preview card opens on the id, not the display string.
				const tmpForeignID = value;
				try
				{
					const entity = await new Promise((resolve, reject) =>
					{
						this.pict.EntityProvider.getEntity(remote, value, (pError, pResult) =>
						{
							if (pError)
							{
								return reject(pError);
							}
							resolve(pResult);
						});
					});
					// A dangling reference (the target row no longer exists — e.g. a system user id that
					// was never seeded) comes back as the endpoint's error body rather than an entity.
					// Render the raw id, unlinked: it carries more information than a blank cell, and
					// matches how a found-but-nameless entity already renders.
					if (!entity || (entity.Error && entity.StatusCode))
					{
						return fCallback(null, recordText(this.pict, value));
					}
					if (remote === 'User')
					{
						// Compose what the user record actually has; fall back through the common
						// name fields rather than printing "undefined undefined".
						const tmpUserName = [ entity.NameFirst, entity.NameLast ].filter((pPart) => (typeof(pPart) === 'string') && pPart.trim().length > 0).join(' ');
						value = tmpUserName || entity.FullName || entity.Name || entity.LoginID || value;
					}
					else if (entity?.Name)
					{
						value = entity.Name;
					}
					else if (entity?.Title)
					{
						value = entity.Title;
					}
					else if (entity?.Hash)
					{
						value = entity.Hash;
					}
					// The name is a record's; the link or the preview trigger that goes around it is ours.
					value = recordText(this.pict, value);
					if (this.pict.PictSectionRecordSet.recordSetProviderConfigurations[remote])
					{
						// A registered preview card supersedes the plain link: the trigger opens the anchored
						// mini-card (which carries its own "view" action/route). Degrades to the link when no
						// card is registered for the referenced record-set.
						const tmpCardManager = this.pict.providers.RecordSetCardManager;
						if (tmpCardManager && tmpCardManager.hasCard(remote))
						{
							value = tmpCardManager.triggerHTML(remote, tmpForeignID, value);
						}
						else
						{
							const url = this.pict.parseTemplateByHash('PRSP-Read-Link-URL-Template', { Payload: { Payload: { RecordSet: remote, GUIDAddress: `GUID${ remote }` }, Data: entity }});
							value = `<a href="${ url }">${ value }</a>`;
						}
					}
				}
				catch (e)
				{
					this.pict.log.error(`[RecordSet-MetaController]  Unable to fetch entity: ${ e }`);
					return fCallback(e, '');
				}
				return fCallback(null, value);
			}
			return fCallback(null, recordText(this.pict, value));
		});
	}

	/*
		"DefaultRecordSetConfigurations":
			[
				{
					"RecordSet": "Book",

					"RecordSetType": "MeadowEndpoint", // Could be "Custom" which would require a provider to already be created for the record set.
					"RecordSetMeadowEntity": "Book",   // This leverages the /Schema endpoint to get the record set columns.

					"RecordSetURLPrefix": "http://www.datadebase.com:8086/1.0/"
				},
				{
					"RecordSet": "Author",

					"RecordSetType": "MeadowEndpoint",
					"RecordSetMeadowEntity": "Author",

					"RecordSetURLPrefix": "http://www.datadebase.com:8086/1.0/"
				},
				{
					"RecordSet": "RandomizedValues",

					"RecordSetType": "Custom" // This means the `PS-RSP-RandomizedValues` provider will be checked for to get records.
				}
			]
	 */

	/**
	 * @param {string} pRecordSet - The RecordSet name to get the configuration for.
	 *
	 * @return {Record<string, any>} - The registered configuration for the RecordSet
	 */
	getRecordSetConfiguration(pRecordSet)
	{
		return this.recordSetProviderConfigurations[pRecordSet];
	}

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
	resolveForeignEntity(pFieldName, pRecordSetConfiguration, pOwnIDField)
	{
		if (!pFieldName || (typeof pFieldName !== 'string')) { return false; }
		// 1. Explicit per-record-set mapping wins (declares exceptions; a falsy value opts a column out).
		const tmpMap = pRecordSetConfiguration && pRecordSetConfiguration.ForeignKeyEntities;
		if (tmpMap && Object.prototype.hasOwnProperty.call(tmpMap, pFieldName))
		{
			return tmpMap[pFieldName] || false;
		}
		// 2. Plain ID<Entity> convention, validated against the registered record-sets.
		if ((pFieldName === pOwnIDField) || (pFieldName === 'IDCustomer')) { return false; }
		if (!pFieldName.startsWith('ID')) { return false; }
		const tmpRemote = pFieldName.slice(2);
		if (!tmpRemote) { return false; }
		return this.recordSetProviderConfigurations[tmpRemote] ? tmpRemote : false;
	}

	/**
	 * @param {Record<string, any>} pRecordSetConfiguration - The RecordSet configuration to load.
	 */
	loadRecordSetConfiguration(pRecordSetConfiguration)
	{
		if (typeof pRecordSetConfiguration !== 'object')
		{
			this.fable.log.error(`RecordSetMetacontroller: ${this.UUID} loadRecordSetConfiguration called with invalid configuration.`);
			return false;
		}
		if ((!('RecordSet' in pRecordSetConfiguration)) || (pRecordSetConfiguration.RecordSet === ''))
		{
			this.fable.log.error(`RecordSetMetacontroller: ${this.UUID} loadRecordSetConfiguration called with invalid configuration. Missing RecordSet.`);
			return false;
		}

		// Normalize the whole-row-click opt-in to a STRICT boolean. The action-cell and column-header
		// templates branch on it with TIfAbs's TRUE/FALSE operators, which test `=== true` / `=== false`.
		// An absent (undefined) or loose ('true') value would satisfy neither branch, leaving the actions
		// column empty — so coerce it to a real true/false here, once, for every render path.
		pRecordSetConfiguration.RowClickOpensRecord = (pRecordSetConfiguration.RowClickOpensRecord === true || pRecordSetConfiguration.RowClickOpensRecord === 'true');

		// Bulk-delete opt-ins, normalized to STRICT booleans (the List title-bar button and the delete
		// screen branch on them the same way RowClickOpensRecord does, via TIfAbs TRUE/FALSE operators).
		pRecordSetConfiguration.RecordSetAllowBulkDelete = (pRecordSetConfiguration.RecordSetAllowBulkDelete === true || pRecordSetConfiguration.RecordSetAllowBulkDelete === 'true');
		// Advanced delete — reassign a record's relationships to a replacement before deleting it.
		pRecordSetConfiguration.RecordSetAdvancedDelete = (pRecordSetConfiguration.RecordSetAdvancedDelete === true || pRecordSetConfiguration.RecordSetAdvancedDelete === 'true');

		// The bulk-delete screen reuses the recordset filter experience under the 'BulkDelete' view context.
		// The filter search box builds its navigation URL from RecordSetFilterURLTemplate-<Context>; inject a
		// BulkDelete template so a filter search navigates to the bulk-delete filtered route rather than the
		// filter view's hardcoded List fallback. A host-provided template always wins.
		if (pRecordSetConfiguration.RecordSetAllowBulkDelete && !pRecordSetConfiguration['RecordSetFilterURLTemplate-BulkDelete'])
		{
			pRecordSetConfiguration['RecordSetFilterURLTemplate-BulkDelete'] = `/PSRS/${pRecordSetConfiguration.RecordSet}/BulkDelete/FilteredTo/{~D:Record.FilterString~}`;
		}

		// One-to-many dependents (child entities with an FK back at this recordset) drive advanced-delete
		// reassociation. Register them with the DependentManager now — the provider is registered in
		// initialize() before any config loads, and this path also covers runtime loadRecordSetDynamically.
		if (Array.isArray(pRecordSetConfiguration.RecordSetDependents) && this.pict.providers.RecordSetDependentManager)
		{
			this.pict.providers.RecordSetDependentManager.addDependents(pRecordSetConfiguration.RecordSet, pRecordSetConfiguration.RecordSetDependents);
		}

		let tmpExtraColumnHeaderTemplateHash = `RecordSet-List-ExtraColumnHeader-${pRecordSetConfiguration.RecordSet}`;
		pRecordSetConfiguration.RecordSetListExtraColumnsHeaderTemplateHash = tmpExtraColumnHeaderTemplateHash;
		let tmpExtraColumnRowTemplateHash = `RecordSet-List-ExtraColumnRow-${pRecordSetConfiguration.RecordSet}`;
		pRecordSetConfiguration.RecordSetListExtraColumnRowTemplateHash = tmpExtraColumnRowTemplateHash;
		if (pRecordSetConfiguration.RecordSetListHasExtraColumns)
		{
			let tmpRecordSetExtraColumnHeaderTemplate = pRecordSetConfiguration.RecordSetListExtraColumnsHeaderTemplate;
			if (tmpRecordSetExtraColumnHeaderTemplate === undefined)
			{
				tmpRecordSetExtraColumnHeaderTemplate = '';
			}
			let tmpRecordSetExtraColumnRowTemplate = pRecordSetConfiguration.RecordSetListExtraColumnRowTemplate;
			if (tmpRecordSetExtraColumnRowTemplate === undefined)
			{
				tmpRecordSetExtraColumnRowTemplate = '';
			}
			this.fable.TemplateProvider.addTemplate(tmpExtraColumnHeaderTemplateHash, tmpRecordSetExtraColumnHeaderTemplate);
			this.fable.TemplateProvider.addTemplate(tmpExtraColumnRowTemplateHash, tmpRecordSetExtraColumnRowTemplate);
		}
		else
		{
			this.fable.TemplateProvider.addTemplate(tmpExtraColumnHeaderTemplateHash, '');
			this.fable.TemplateProvider.addTemplate(tmpExtraColumnRowTemplateHash, '');
		}

		let tmpProvider = false;

		const providerConfiguration = Object.assign({}, {Hash: `RSP-Provider-${pRecordSetConfiguration.RecordSet}`}, pRecordSetConfiguration);
		this.recordSetProviderConfigurations[providerConfiguration.RecordSet] = providerConfiguration;

		switch (pRecordSetConfiguration.RecordSetType)
		{
			case 'MeadowEndpoint':
				// Create a Meadow Endpoints provider
				// Allow the Record Set to optionally point to a different entity
				if (`RecordSetMeadowEntity` in pRecordSetConfiguration)
				{
					providerConfiguration.Entity = pRecordSetConfiguration.RecordSetMeadowEntity;
				}
				else
				{
					providerConfiguration.Entity = pRecordSetConfiguration.RecordSet;
				}
				if (`FilterEndpointOverride` in pRecordSetConfiguration)
				{
					providerConfiguration.FilterEndpointOverride = pRecordSetConfiguration.FilterEndpointOverride;
				}
				else
				{
					providerConfiguration.FilterEndpointOverride = null;
				}
				// Default the URLPrefix to the base URLPrefix
				if (`RecordSetURLPrefix` in pRecordSetConfiguration)
				{
					providerConfiguration.URLPrefix = pRecordSetConfiguration.RecordSetURLPrefix;
				}
				else
				{
					providerConfiguration.URLPrefix = '/1.0/';
				}
				if (`RecordSetIgnoreFilterFields` in pRecordSetConfiguration)
				{
					providerConfiguration.IgnoreFilterFields = pRecordSetConfiguration.RecordSetIgnoreFilterFields;
				}
				else
				{
					providerConfiguration.IgnoreFilterFields = [ 'Deleted', 'DeletingIDUser', 'DeleteDate' ];
				}
				// Columns that look like foreign keys but are denormalized data, so the
				// provider must not bulk-prefetch them as connected entities.
				if (`RecordSetIgnoreConnectedEntityFields` in pRecordSetConfiguration)
				{
					providerConfiguration.IgnoreConnectedEntityFields = pRecordSetConfiguration.RecordSetIgnoreConnectedEntityFields;
				}
				if (`RecordSetFieldFilterClauses` in pRecordSetConfiguration)
				{
					providerConfiguration.FieldFilterClauses = pRecordSetConfiguration.RecordSetFieldFilterClauses;
				}
				// A pre-supplied schema (e.g. bundled into an app manifest) lets the provider skip
				// the per-entity /Schema fetch at initialization. Absent, the provider fetches as before.
				if (`RecordSetSchema` in pRecordSetConfiguration)
				{
					providerConfiguration.ProvidedSchema = pRecordSetConfiguration.RecordSetSchema;
				}

				tmpProvider = this.recordSetProviders[pRecordSetConfiguration.RecordSet] = this.fable.addProvider(providerConfiguration.Hash, providerConfiguration, ProviderMeadowEndpoints);
				break;
			default:
			case 'Custom':
				// Create a custom provider
				if (`ProviderHash` in providerConfiguration)
				{
					if (!(providerConfiguration.ProviderHash in this.fable.servicesMap))
					{
						this.fable.log.error(`RecordSetMetacontroller: ${this.UUID} loadRecordSetConfiguration called with invalid configuration. ProviderHash ${providerConfiguration.ProviderHash} not found.  Falling back to base.`);
						tmpProvider = this.recordSetProviders[providerConfiguration.RecordSet] = this.fable.servicesMap[providerConfiguration.ProviderHash];
					}
					else
					{
						tmpProvider = this.recordSetProviders[providerConfiguration.RecordSet] = this.fable.addProvider(providerConfiguration.Hash, providerConfiguration, ProviderBase);
					}
				}
				else
				{
					tmpProvider = this.recordSetProviders[providerConfiguration.RecordSet] = this.fable.addProvider(providerConfiguration.Hash, providerConfiguration, ProviderBase);
				}
				break;
		}

		return tmpProvider;
	}

	/**
	 * @param {Array<Record<string, any>>} pRecordSetConfigurationArray - An array of RecordSet configurations to load.
	 */
	loadRecordSetConfigurationArray(pRecordSetConfigurationArray)
	{
		if (!Array.isArray(pRecordSetConfigurationArray))
		{
			this.fable.log.error(`RecordSetMetacontroller: ${this.UUID} loadRecordSetConfigurationArray called with invalid configuration.`);
			return false;
		}
		if (pRecordSetConfigurationArray.length === 0)
		{
			this.fable.log.error(`RecordSetMetacontroller: ${this.UUID} loadRecordSetConfigurationArray called with empty configuration.`);
			return false;
		}
		for (let i = 0; i < pRecordSetConfigurationArray.length; i++)
		{
			if (!this.loadRecordSetConfiguration(pRecordSetConfigurationArray[i]))
			{
				this.fable.log.error(`RecordSetMetacontroller: ${this.UUID} loadRecordSetConfigurationArray called with invalid configuration:`,pRecordSetConfigurationArray[i]);
			}
		}
	}

	/**
	 * @param {Record<string, any> | string} pRecordSet - The RecordSet configuration or hash to load dynamically.
	 * @param {string} [pEntity] - (optional) The Entity type to use (defaults to the RecordSet name if not provided).
	 * @param {string} [pDefaultFilter] - (optional) The default filter to use.
	 */
	loadRecordSetDynamically(pRecordSet, pEntity, pDefaultFilter)
	{
		if (typeof(pRecordSet) === 'object')
		{
			const tmpRecordSetProviderHash = `RSP-Provider-${pRecordSet.RecordSet}`;
			this.loadRecordSetConfiguration(pRecordSet);

			return this.fable.providers[tmpRecordSetProviderHash].initializeAsync((pError) =>
				{
					if (pError)
					{
						this.log.error(`RecordSet [${pRecordSet.RecordSet}] dynamically loaded with error: ${pError.message || pError}`, { Stack: pError.stack });
						return;
					}
					this.log.trace(`RecordSet [${pRecordSet.RecordSet} dynamically loaded.`);
				})
		}

		if (typeof(pRecordSet) === 'string')
		{
			const tmpRecordSet = pRecordSet;
			const tmpRecordSetProviderHash = `RSP-Provider-${tmpRecordSet}`;

			const tmpEntity = (typeof(pEntity) === 'string') ? pEntity : tmpRecordSet;
			const tmpDefaultFilter = (typeof(pDefaultFilter) === 'string') ? pDefaultFilter : '';
			const tmpRecordSetConfiguration = {
				"RecordSet": tmpRecordSet,


				"RecordSetType": "MeadowEndpoint",
				"RecordSetMeadowEntity": tmpEntity,
				"RecordSetDefaultFilter": tmpDefaultFilter,

				"RecordSetURLPrefix": "/1.0/"
			};

			this.loadRecordSetConfiguration(tmpRecordSetConfiguration);
			return this.fable.providers[tmpRecordSetProviderHash].initializeAsync(
				(pError) =>
				{
					if (pError)
					{
						this.log.error(`RecordSet [${tmpRecordSet}] dynamically loaded with error: ${pError.message || pError}`, { Stack: pError.stack });
						return;
					}
					this.log.trace(`RecordSet [${tmpRecordSetConfiguration.RecordSet} dynamically loaded.`);
				});
		}

		this.log.error(`RecordSet MetaController loadRecordSetDynamically called with invalid parameter (expected an Object or String - parameter was ${typeof(pRecordSet)}.`);
		return false;
	}

	/**
	 * @param {Record<string, any>} pRoutePayload - The route payload containing the RecordSet and optional Entity and DefaultFilter.
	 */
	handleLoadDynamicRecordSetRoute(pRoutePayload)
	{
		if (typeof(pRoutePayload) != 'object')
		{
			throw new Error(`Pict RecordSet List view route handler called with invalid route payload.`);
		}

		const tmpRecordSet = pRoutePayload.data.RecordSet;

		const tmpEntity = pRoutePayload.data.Entity ? pRoutePayload.data.Entity : tmpRecordSet;
		const tmpDefaultFilter = pRoutePayload.data.DefaultFilter ? pRoutePayload.data.DefaultFilter : '';

		// An address can come from anybody, and the pages write these two names into their markup and scripts. Every object has something
		// under a name like "constructor" already. A build with Babel writes a pattern of all letters and digits out in full, which takes
		// 10 kB, unless it is made here.
		if ([ tmpRecordSet, tmpEntity ].some((pName) => (pName in {}) || !new RegExp('^[\\p{L}\\p{N}_ .-]+$', 'u').test(pName)))
		{
			this.log.warn('RecordSet MetaController did not load the record set in the address: its name and its entity can have letters, digits, spaces, dots, "-" and "_" only, and cannot be a name that every object has, such as "constructor".');
			return false;
		}

		// Nor does an address replace a record set that the app has, with its filters.
		const tmpConfiguration = this.recordSetProviderConfigurations[tmpRecordSet];
		if (tmpConfiguration && !this._ConfigurationsFromAddresses.has(tmpConfiguration))
		{
			this.log.warn(`RecordSet MetaController did not load the record set in the address: the app has a record set [${ tmpRecordSet }] already.`);
			return false;
		}

		const tmpResult = this.loadRecordSetDynamically(tmpRecordSet, tmpEntity, tmpDefaultFilter);
		const tmpLoadedConfiguration = this.recordSetProviderConfigurations[tmpRecordSet];
		if (tmpLoadedConfiguration)
		{
			this._ConfigurationsFromAddresses.add(tmpLoadedConfiguration);
		}
		return tmpResult;
	}

	/**
	 * @param {import('pict-router')} pPictRouter - The Pict Router to add the routes to.
	 */
	addRoutes(pPictRouter)
	{
		pPictRouter.addRoute('/PSRS/:RecordSet/LoadDynamic', this.handleLoadDynamicRecordSetRoute.bind(this));
		pPictRouter.addRoute('/PSRS/:RecordSet/LoadDynamic/:Entity', this.handleLoadDynamicRecordSetRoute.bind(this));
		pPictRouter.addRoute('/PSRS/:RecordSet/LoadDynamic/:Entity/:DefaultFilter', this.handleLoadDynamicRecordSetRoute.bind(this));
		return true;
	}

	/**
	 * @param {string} pCapability - The capability to check for.
	 */
	async checkSession(pCapability)
	{
		for (const sessionProvider of this.sessionProviders)
		{
			if (!await sessionProvider(pCapability))
			{
				return false;
			}
		}
		return true;
	}

	/**
	 * @param {string} pNameTemplate - The name template for the record link.
	 * @param {string} pURLTemplate - The URL template for the record link.
	 * @param {boolean} pDefault - Whether this is a default link template.
	 *
	 * @return {Record<string, any>} - The link template object that was added.
	 */
	addRecordLinkTemplate(pNameTemplate, pURLTemplate, pDefault)
	{
		return this.fable.providers.RecordSetLinkManager.addRecordLinkTemplate(pNameTemplate, pURLTemplate, pDefault);
	}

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
	async repointRecordRelationships(pRecordSet, pFromID, pToID)
	{
		const tmpResult = { associations: [], dependents: [], repointed: 0, deletedDuplicate: 0, failed: 0, selfRepoint: false };
		if (pFromID === undefined || pFromID === null || pFromID === '' || pToID === undefined || pToID === null || pToID === '' || String(pFromID) === String(pToID))
		{
			tmpResult.selfRepoint = (String(pFromID) === String(pToID));
			return tmpResult;
		}

		const tmpAssociationManager = this.pict.providers.RecordSetAssociationManager;
		if (tmpAssociationManager)
		{
			const tmpHashes = tmpAssociationManager.getAssociationsForRecordSet(pRecordSet);
			for (let i = 0; i < tmpHashes.length; i++)
			{
				const tmpRepoint = await tmpAssociationManager.repointJoins(tmpHashes[i], pRecordSet, pFromID, pToID);
				tmpResult.associations.push(Object.assign({ Association: tmpHashes[i] }, tmpRepoint));
				tmpResult.repointed += tmpRepoint.repointed;
				tmpResult.deletedDuplicate += tmpRepoint.deletedDuplicate;
				tmpResult.failed += tmpRepoint.failed;
			}
		}

		const tmpDependentManager = this.pict.providers.RecordSetDependentManager;
		if (tmpDependentManager)
		{
			const tmpDependents = tmpDependentManager.getDependentsForRecordSet(pRecordSet);
			for (let i = 0; i < tmpDependents.length; i++)
			{
				const tmpRepoint = await tmpDependentManager.repointDependent(tmpDependents[i], pFromID, pToID, pRecordSet);
				tmpResult.dependents.push(Object.assign({ Entity: tmpDependents[i].Entity, FKField: tmpDependents[i].FKField }, tmpRepoint));
				tmpResult.repointed += tmpRepoint.repointed;
				tmpResult.failed += tmpRepoint.failed;
			}
		}

		return tmpResult;
	}

	initialize()
	{
		if (this.has_initialized)
		{
			this.fable.log.warn(`RecordSetMetacontroller: ${this.UUID} already initialized and initialized was called a second time.`);
			return this;
		}

		this.fable.addProvider('RecordSetLinkManager', {}, ProviderLinkManager);

		// Joined-entity association manager — the registry + data layer behind the Association read-tab
		// and the Bulk Associate screen. Associations are parsed from settings.Associations below.
		this.fable.addProvider('RecordSetAssociationManager', {}, ProviderAssociationManager);

		// One-to-many dependent manager — the registry + data layer for child entities that carry a foreign
		// key back at a recordset (RecordSetDependents). Drives advanced-delete reassociation. Registered
		// before any recordset config loads so loadRecordSetConfiguration can register dependents inline.
		this.fable.addProvider('RecordSetDependentManager', {}, ProviderDependentManager);

		// Record preview cards — a global registry of small, config-driven record cards (popover on a
		// trigger). Layouts are parsed from settings.RecordCards below.
		this.fable.addProvider('RecordSetCardManager', {}, ProviderCardManager);

		// Column visibility persistence — only register the built-in localStorage provider when the
		// host hasn't supplied its own (the documented seam for server-side per-user persistence).
		if (!('ColumnDataProvider' in this.fable.providers))
		{
			this.fable.addProvider('ColumnDataProvider', libProviderColumnData.default_configuration, libProviderColumnData);
		}

		// Add the subviews internally and externally
		this.pict.addTemplate(require('../templates/Pict-Template-FilterView.js'));
		this.pict.addTemplate(require('../templates/Pict-Template-FilterInstanceViews.js'));
		this.pict.addTemplate(require('../templates/Pict-Template-RecordCard.js'));
		this.pict.addTemplate(require('../views/filters').Base);
		this.childViews.errorNotFound = this.fable.addView('RSP-RecordSet-Error-NotFound', ViewDefinitionRecordSetErrorNotFound);
		this.childViews.list = this.fable.addView('RSP-RecordSet-List', this.options, ViewRecordSetList);
		this.childViews.read = this.fable.addView('RSP-RecordSet-Read', this.options, ViewRecordSetRead);
		this.childViews.create = this.fable.addView('RSP-RecordSet-Create', this.options, ViewRecordSetCreate);
		this.childViews.dashboard = this.fable.addView('RSP-RecordSet-Dashboard', this.options, ViewRecordSetDashboard);
		this.childViews.associate = this.fable.addView('RSP-RecordSet-Associate', this.options, ViewRecordSetAssociate);
		this.childViews.associateMatrix = this.fable.addView('RSP-RecordSet-AssociateMatrix', this.options, ViewRecordSetAssociateMatrix);
		this.childViews.associateUnlink = this.fable.addView('RSP-RecordSet-AssociateUnlink', this.options, ViewRecordSetAssociateUnlink);
		this.childViews.bulkDelete = this.fable.addView('RSP-RecordSet-BulkDelete', this.options, ViewRecordSetBulkDelete);

		// Initialize the subviews
		this.childViews.list.initialize();
		this.childViews.read.initialize();
		this.childViews.create.initialize();
		this.childViews.dashboard.initialize();
		this.childViews.associate.initialize();
		this.childViews.associateMatrix.initialize();
		this.childViews.associateUnlink.initialize();
		this.childViews.bulkDelete.initialize();

		// Now initialize the router

		if (this.fable.settings.hasOwnProperty('Filters') && typeof this.fable.settings.Filters === 'object')
		{
			for (const tmpFilterKey of Object.keys(this.fable.settings.Filters))
			{
				const filterArray = Array.isArray(this.fable.settings.Filters[tmpFilterKey]) ? this.fable.settings.Filters[tmpFilterKey] : [this.fable.settings.Filters[tmpFilterKey]];
				for (let x = 0; x < filterArray.length; x++)
				{
					if (!filterArray[x].DisplayName)
					{
						filterArray[x].DisplayName = filterArray[x].Label || tmpFilterKey;
					}
					this.pict.providers.FilterManager.addFilter(filterArray[x].FilterKey || `${ tmpFilterKey }${ x ? `_${ x }` : '' }`, filterArray[x]);
				}
			}
		}

		if (this.fable.settings.hasOwnProperty('FilterCriteria') && typeof this.fable.settings.FilterCriteria === 'object')
		{
			for (const tmpFilterCriterionKey of Object.keys(this.fable.settings.FilterCriteria))
			{
				this.pict.providers.FilterManager.addFilterCriteria(tmpFilterCriterionKey, this.fable.settings.FilterCriteria[tmpFilterCriterionKey]);
			}
		}

		if (this.fable.settings.hasOwnProperty('Associations') && typeof this.fable.settings.Associations === 'object')
		{
			for (const tmpAssociationKey of Object.keys(this.fable.settings.Associations))
			{
				this.pict.providers.RecordSetAssociationManager.addAssociation(tmpAssociationKey, this.fable.settings.Associations[tmpAssociationKey]);
			}
		}

		if (this.fable.settings.hasOwnProperty('RecordCards') && typeof this.fable.settings.RecordCards === 'object')
		{
			for (const tmpRecordCardKey of Object.keys(this.fable.settings.RecordCards))
			{
				this.pict.providers.RecordSetCardManager.registerCard(tmpRecordCardKey, this.fable.settings.RecordCards[tmpRecordCardKey]);
			}
		}

		if (this.fable.settings.hasOwnProperty('DefaultRecordSetConfigurations'))
		{
			this.loadRecordSetConfigurationArray(this.fable.settings.DefaultRecordSetConfigurations);
		}

		for (const [ tmpManifestKey, tmpManifest ] of Object.entries(this.fable.settings.Manifests || {}))
		{
			if (!tmpManifest || !tmpManifest.Scope || !tmpManifest.Descriptors)
			{
				this.pict.log.error(`RecordSetDashboard: Invalid manifest: ${tmpManifestKey}.`, tmpManifest);
				continue;
			}
			if (tmpManifestKey !== tmpManifest.Scope)
			{
				this.pict.log.error(`RecordSetDashboard: Manifest key ${tmpManifestKey} does not match manifest scope ${tmpManifest.Scope}.  This is bad.  Fix it.`);
			}
			if (!tmpManifest.Form)
			{
				this.generateManifestTableCells(tmpManifest);
			}
			this.manifestDefinitions[tmpManifest.Scope] = tmpManifest;
			this.manifests[tmpManifest.Scope] = tmpManifest.Form ? tmpManifest : this.pict.newManyfest(tmpManifest);
		}

		// App-level field-decoration policy overlays the module default (see _DEFAULT_CONFIGURATION /
		// resolveFieldDecoration). One object drives the whole fleet of entity pickers this module builds.
		if (this.fable.settings.hasOwnProperty('FieldDecoration') && typeof this.fable.settings.FieldDecoration === 'object')
		{
			this.options.FieldDecoration = Object.assign({}, this.options.FieldDecoration, this.fable.settings.FieldDecoration);
		}

		this.has_initialized = true;

		// Load pict-router if it isn't loaded
		if (!('RecordSetRouter' in this.fable.providers))
		{
			this.fable.addProvider('RecordSetRouter', {}, ProviderRouter);
			this.fable.providers.RecordSetRouter.initialize();
		}

		return true;
	}

	getManifest(pScope)
	{
		return this.manifests[pScope];
	}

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
	resolveFieldDecoration(pEntity)
	{
		const tmpPolicy = (this.options && typeof this.options.FieldDecoration === 'object' && this.options.FieldDecoration) || {};
		let tmpEnabled = (tmpPolicy.Global === true);
		let tmpEntityIgnore = [];
		const tmpEntityPolicy = (tmpPolicy.Entities && pEntity) ? tmpPolicy.Entities[pEntity] : undefined;
		if (tmpEntityPolicy === true)
		{
			tmpEnabled = true;
		}
		else if (tmpEntityPolicy === false)
		{
			tmpEnabled = false;
		}
		else if (tmpEntityPolicy && typeof tmpEntityPolicy === 'object')
		{
			tmpEnabled = (tmpEntityPolicy.Enabled !== false);
			if (Array.isArray(tmpEntityPolicy.IgnoreFields))
			{
				tmpEntityIgnore = tmpEntityPolicy.IgnoreFields;
			}
		}
		if (!tmpEnabled)
		{
			return { Enabled: false, IgnoreFields: [] };
		}
		const tmpIgnoreFields = [].concat(
			Array.isArray(tmpPolicy.IgnoreFields) ? tmpPolicy.IgnoreFields : [],
			tmpEntityIgnore);
		if (pEntity)
		{
			tmpIgnoreFields.push(`GUID${pEntity}`);
		}
		return { Enabled: true, IgnoreFields: tmpIgnoreFields };
	}

	/**
	 * Stamp the resolved field-decoration flags onto a picker config, in place. The single call every
	 * picker-creation site in this module uses so the policy is applied identically everywhere.
	 *
	 * @param {Record<string, any>} pConfig - A picker config (createPicker / createEntityPicker).
	 * @param {string} pEntity - The entity the picker searches.
	 * @return {Record<string, any>} The same config, decorated when the entity is opted in.
	 */
	applyFieldDecoration(pConfig, pEntity)
	{
		if (!pConfig)
		{
			return pConfig;
		}
		const tmpDecoration = this.resolveFieldDecoration(pEntity);
		if (tmpDecoration.Enabled)
		{
			pConfig.AllowFieldDecoration = true;
			pConfig.DecorationIgnoreFields = tmpDecoration.IgnoreFields;
		}
		return pConfig;
	}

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
	applyRecordText(pConfig)
	{
		// With a MapRecord of its own, an app decides what an option says.
		if (!pConfig || (typeof pConfig.MapRecord === 'function') || !isOptedIn(this.pict, 'RecordSetEscapeText'))
		{
			return pConfig;
		}
		const fIsMissing = (pValue) => (pValue === undefined) || (pValue === null) || (pValue === '');
		const tmpOwnRecords = new WeakMap();
		pConfig.MapRecord = (pRecord) =>
		{
			let tmpText = pConfig.TextTemplate ? this.pict.parseTemplate(textTemplate(this.pict, pConfig.TextTemplate), pRecord) : pRecord[pConfig.TextField || 'Name'];
			if (pConfig.JoinEntity && !fIsMissing(pRecord.JoinName))
			{
				const tmpNames = [ pRecord.JoinName, fIsMissing(tmpText) ? '' : tmpText ];
				tmpText = ((pConfig.JoinEntityFirst === false) ? tmpNames.reverse() : tmpNames).join((typeof pConfig.JoinSeparator === 'string') ? pConfig.JoinSeparator : ' - ');
			}
			/** @type {Record<string, any>} */
			const tmpOption = { Value: pRecord[pConfig.ValueField || `ID${ pConfig.Entity }`], Text: tmpText, Record: pRecord };
			if (pConfig.EntityTag)
			{
				tmpOption.Tag = recordFieldText(this.pict, pRecord[pConfig.EntityTag]);
			}
			if (Array.isArray(pConfig.EntityTags) && (pConfig.EntityTags.length > 0))
			{
				tmpOption.Tags = this.pict.providers.RecordSetAssociationManager.composeChips(pConfig.EntityTags, pRecord).map((pChip) => recordText(this.pict, pChip));
			}
			if (pConfig.AllowFieldDecoration)
			{
				tmpOption.Record = Object.fromEntries(Object.entries(pRecord).map(([ pField, pValue ]) => [ pField, recordFieldText(this.pict, pValue) ]));
				tmpOwnRecords.set(tmpOption.Record, pRecord);
			}
			return tmpOption;
		};
		// The copy is for the page only. A handler gets the record itself.
		const fOnChange = pConfig.OnChange;
		if (typeof fOnChange === 'function')
		{
			pConfig.OnChange = (pValue, pOption) => fOnChange(pValue, tmpOwnRecords.has(pOption?.Record) ? Object.assign({}, pOption, { Record: tmpOwnRecords.get(pOption.Record) }) : pOption);
		}
		return pConfig;
	}

	/**
	 * Register a manifest at runtime, after initialization. This is the
	 * equivalent of adding a manifest to `fable.settings.Manifests` before
	 * init, but callable after the fact.
	 *
	 * @param {Record<string, any>} pManifest - The manifest to register. Must have `Scope` and `Descriptors`.
	 */
	addManifest(pManifest)
	{
		if (!pManifest || !pManifest.Scope || !pManifest.Descriptors)
		{
			this.pict.log.error(`RecordSetMetacontroller: addManifest called with invalid manifest.`, pManifest);
			return;
		}
		if (!pManifest.Form)
		{
			this.generateManifestTableCells(pManifest);
		}
		this.manifestDefinitions[pManifest.Scope] = pManifest;
		this.manifests[pManifest.Scope] = pManifest.Form ? pManifest : this.pict.newManyfest(pManifest);
	}

	/**
	 * @param {Record<string, any>} pManifest - The manifest to generate table cells for.
	 */
	generateManifestTableCells(pManifest)
	{
		if (!pManifest || !pManifest.Descriptors || !pManifest.Scope)
		{
			this.pict.log.error(`RecordSetDashboard: No manifest or descriptors found for ${pManifest}.  Cannot generate table cells.`);
			if (pManifest)
			{
				pManifest.TableCells = [];
			}
			return;
		}
		const tmpTableCells = Object.entries(pManifest.Descriptors || {}).filter(([ key, descriptor ]) => descriptor.PictDashboard).map(([ key, descriptor ]) =>
		{
			const tmpPictDashboard = descriptor.PictDashboard;
			if (tmpPictDashboard?.Equation && !tmpPictDashboard.ValueTemplate)
			{
				// The result of an equation can be what the record says.
				const tmpSolve = isOptedIn(this.pict, 'RecordSetEscapeText') ? '{~RecordText:SBR' : '{~SBR';
				//FIXME: is this the right mapping?
				if (tmpPictDashboard.EquationNamespaceScope === 'Full')
				{
					tmpPictDashboard.ValueTemplate = `${ tmpSolve }:Record.Data.PictDashboard.Equation::Pict.PictSectionRecordSet.getManifest(Record.Data.ManifestHash)~}`;
				}
				else
				{
					tmpPictDashboard.ValueTemplate = `${ tmpSolve }:Record.Data.PictDashboard.Equation:Record.Payload:Pict.PictSectionRecordSet.getManifest(Record.Data.ManifestHash)~}`;
				}
			}
			if (!tmpPictDashboard.ValueTemplate)
			{
				tmpPictDashboard.ValueTemplate = '{~ProcessCell:Record.Data.Key~}';
			}
			return {
				Key: key,
				DisplayName: descriptor.Name || key,
				ManifestHash: pManifest.Scope,
				PictDashboard: tmpPictDashboard,
				// Column-chooser default visibility: a descriptor can ship hidden-by-default and be
				// turned on by the user (when the recordset enables RecordSetListColumnChooser).
				DefaultHidden: (descriptor.DefaultHidden === true),
			};
		});
		pManifest.TableCells = tmpTableCells;
	}

}

module.exports = RecordSetMetacontroller;

RecordSetMetacontroller.default_configuration = _DEFAULT_CONFIGURATION;
