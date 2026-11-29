/*
	Record page (RSP-RecordSet-Read) tests, driven through the router against the real MeadowEndpoints
	providers and pict's EntityProvider cache, with a stand-in for the REST API:
	- no record text is parsed as markup (the old {~DJ:Record~} dump, the unescaped header title)
	- the page binds a copy of the fetched record, and a successful write drops the cached lookup, so a
	  refused Save then Cancel shows the stored record, and an accepted Save then View shows the saved one
	- a Basic page after a tabbed one runs no tabs, and a View tab renders with a callback
*/

const libBrowserEnv = require('browser-env');

const libPictView = require('pict-view');

const sinon = require('sinon');
const Chai = require('chai');
const Expect = Chai.expect;

const libPict = require('pict');

const libPictSectionRecordSet = require('../source/Pict-Section-RecordSet.js');

class DoNothingApplication extends libPictSectionRecordSet.PictRecordSetApplication
{
	/**
	 * @param {function} fDone - Callback that finishes the test
	 */
	set testDone(fDone)
	{
		this._testDone = fDone;
	}

	onAfterInitialize()
	{
		this._testDone();
		return super.onAfterInitialize();
	}
}

/**
 * A bundled entity schema (as an app manifest hands it over), so no provider fetches /Schema.
 * @param {string} pEntity
 * @param {string} pTextColumn - The entity's display column.
 * @return {Record<string, any>}
 */
function buildSchema(pEntity, pTextColumn)
{
	return {
		title: pEntity, type: 'object', required: [],
		properties:
		{
			[`ID${pEntity}`]: { type: 'integer' },
			[`GUID${pEntity}`]: { type: 'string' },
			[pTextColumn]: { type: 'string', title: pTextColumn },
		},
		MeadowSchema:
		{
			Scope: pEntity, DefaultIdentifier: `ID${pEntity}`,
			Schema:
			[
				{ Column: `ID${pEntity}`, Type: 'AutoIdentity' },
				{ Column: `GUID${pEntity}`, Type: 'AutoGUID' },
				{ Column: pTextColumn, Type: 'String' },
			],
		},
	};
}

const SCHEMAS = { Book: buildSchema('Book', 'Title'), Author: buildSchema('Author', 'Name') };

// What a record's text would need to break out of the old dump's comment and run.
const HOSTILE_TEXT = '--><img src=x onerror=alert(1)>';

/** @return {Record<string, Array<Record<string, any>>>} The stand-in API's rows. */
function buildRows()
{
	return {
		Book:
		[
			{ IDBook: 1, GUIDBook: 'book-1', Title: 'A Book' },
			{ IDBook: 2, GUIDBook: 'book-2', Title: HOSTILE_TEXT },
		],
		Author:
		[
			{ IDAuthor: 1, GUIDAuthor: 'author-1', Name: HOSTILE_TEXT },
		],
	};
}

function buildSettings()
{
	const fRecordSet = (pEntity, pExtra) => Object.assign(
		{
			RecordSet: pEntity,
			RecordSetType: 'MeadowEndpoint',
			RecordSetMeadowEntity: pEntity,
			RecordSetURLPrefix: '/1.0/',
			RecordSetSchema: SCHEMAS[pEntity],
		}, pExtra || {});
	return {
		Product: 'RecordPageTest',
		DefaultRecordSetConfigurations:
		[
			fRecordSet('Book'),
			fRecordSet('Author', { ReadLayout: 'Tab', RecordSetReadTabs: [ { Type: 'View', View: 'Author-Extra-View', Title: 'Extra' } ] }),
		],
	};
}

/**
 * Stand in for the REST API behind the record providers. GETs answer the Schema, Count and GUID-filtered
 * page reads a record page makes from pServer.Rows; a PUT replaces the row, or fails the way a transport
 * error does while pServer.RefuseWrites is set. Every request is logged on pServer.Requests.
 * @param {any} pPict
 * @param {Record<string, any>} pServer
 */
function installFakeAPI(pPict, pServer)
{
	const fEntityOf = (pURL) => { const tmpMatch = /\/1\.0\/(Book|Author)/.exec(pURL); return tmpMatch ? tmpMatch[1] : null; };
	const tmpRestClients = new Set([ 'Book', 'Author' ].map((pEntity) => pPict.providers[`RSP-Provider-${pEntity}`].entityProvider.restClient));
	for (const tmpRestClient of tmpRestClients)
	{
		sinon.stub(tmpRestClient, 'getJSON').callsFake((pRequest, fCallback) =>
		{
			const tmpURL = (typeof pRequest === 'string') ? pRequest : pRequest.url;
			const tmpEntity = fEntityOf(tmpURL);
			pServer.Requests.push(`GET ${tmpURL}`);
			setTimeout(() =>
			{
				if (/\/Schema(\?|$)/.test(tmpURL))
				{
					return fCallback(null, { statusCode: 200 }, SCHEMAS[tmpEntity]);
				}
				const tmpGUIDMatch = /~GUID(?:Book|Author)~EQ~([^~/]+)/.exec(tmpURL);
				const tmpRows = (pServer.Rows[tmpEntity] || []).filter((pRow) => !tmpGUIDMatch || (pRow[`GUID${tmpEntity}`] === decodeURIComponent(tmpGUIDMatch[1])));
				if (/\/Count(\/|\?|$)/.test(tmpURL))
				{
					return fCallback(null, { statusCode: 200 }, { Count: tmpRows.length });
				}
				return fCallback(null, { statusCode: 200 }, JSON.parse(JSON.stringify(tmpRows)));
			}, 0);
		});
		sinon.stub(tmpRestClient, 'putJSON').callsFake((pRequest, fCallback) =>
		{
			const tmpEntity = fEntityOf(pRequest.url);
			pServer.Requests.push(`PUT ${pRequest.url}`);
			setTimeout(() =>
			{
				if (pServer.RefuseWrites)
				{
					return fCallback(new Error('The API refused the write.'));
				}
				const tmpRows = pServer.Rows[tmpEntity];
				const tmpIndex = tmpRows.findIndex((pRow) => pRow[`ID${tmpEntity}`] === pRequest.body[`ID${tmpEntity}`]);
				tmpRows[tmpIndex] = JSON.parse(JSON.stringify(pRequest.body));
				return fCallback(null, { statusCode: 200 }, JSON.parse(JSON.stringify(tmpRows[tmpIndex])));
			}, 0);
		});
	}
}

/**
 * Boot the app, install the stand-in API and the Author page's extra tab view, then hand over to the
 * (async) test body.
 * @param {(pPict: any, pServer: Record<string, any>) => Promise<void>} fReady - The test body.
 * @param {(pError?: Error) => void} fDone - Mocha completion callback.
 */
function buildHarness(fReady, fDone)
{
	let _Pict = new libPict(buildSettings());
	_Pict.LogNoisiness = 0;
	let _Application = new DoNothingApplication(_Pict, {});
	// Pict.safeLoadPictApplication sets this in a real app; the record page's forms read its options.
	_Pict.PictApplication = _Application;
	_Application.testDone = () =>
	{
		const tmpServer = { Rows: buildRows(), Requests: [], RefuseWrites: false };
		installFakeAPI(_Pict, tmpServer);
		_Pict.addView('Author-Extra-View',
			{
				ViewIdentifier: 'Author-Extra-View',
				DefaultRenderable: 'Author-Extra-Renderable',
				DefaultDestinationAddress: '#PSRS-Tab-Extra',
				Templates: [ { Hash: 'Author-Extra-Template', Template: '<p class="author-extra">More about this author</p>' } ],
				Renderables: [ { RenderableHash: 'Author-Extra-Renderable', TemplateHash: 'Author-Extra-Template', DestinationAddress: '#PSRS-Tab-Extra', RenderMethod: 'replace' } ],
			}, libPictView);
		Promise.resolve()
			.then(() => fReady(_Pict, tmpServer))
			.then(() => fDone(), fDone);
	};
	_Application.initialize();
}

/**
 * Run fTrigger (a navigation, or one of the record page's button methods) and resolve once the record
 * page's render callback, tab renders included, has finished.
 * @param {any} pPict
 * @param {() => any} fTrigger
 * @return {Promise<void>}
 */
function paintRecordPage(pPict, fTrigger)
{
	const tmpReadView = pPict.views['RSP-RecordSet-Read'];
	return new Promise((fResolve, fReject) =>
	{
		tmpReadView.renderAsync = (...pArguments) =>
		{
			// One paint: hand the method back to the prototype before rendering.
			delete tmpReadView.renderAsync;
			const tmpCallbackIndex = pArguments.findIndex((pArgument) => (typeof pArgument === 'function'));
			const fRendered = pArguments[tmpCallbackIndex];
			pArguments[tmpCallbackIndex] = (pError) => Promise.resolve(fRendered(pError)).then(() => (pError ? fReject(pError) : fResolve()), fReject);
			return tmpReadView.renderAsync(...pArguments);
		};
		Promise.resolve().then(fTrigger).catch((pError) =>
		{
			delete tmpReadView.renderAsync;
			fReject(pError);
		});
	});
}

/** @param {any} pPict @param {string} pRoute */
function navigate(pPict, pRoute)
{
	return paintRecordPage(pPict, () => pPict.providers.RecordSetRouter.navigate(pRoute));
}

suite
(
	'PictSectionRecordSet Record Page',
	() =>
	{
		setup(() =>
		{
			libBrowserEnv({ url: 'http://localhost/' });
			document.body.innerHTML = '<div id="PRSP_Container"></div>';
		});

		teardown(() =>
		{
			sinon.restore();
		});

		test(
			'no record text is parsed as markup, in the Basic or the Tab layout',
			(fDone) =>
			{
				buildHarness(async (pPict) =>
				{
					for (const tmpHash of [ 'PRSP-Read-Basic-Template', 'PRSP-Read-Tab-Template' ])
					{
						Expect(pPict.TemplateProvider.getTemplate(tmpHash)).to.not.contain('{~DJ:', `${tmpHash} should not dump the record.`);
					}

					for (const tmpRoute of [ '/PSRS/Book/View/book-2', '/PSRS/Author/View/author-1' ])
					{
						await navigate(pPict, tmpRoute);
						const tmpTitle = document.querySelector('#PRSP_Container h1.prsp-read-title');
						Expect(tmpTitle, `${tmpRoute}: the record page should have painted its header.`).to.not.equal(null);
						Expect(tmpTitle.textContent.trim()).to.equal(HOSTILE_TEXT, `${tmpRoute}: the title should read as text.`);
						Expect(document.querySelectorAll('#PRSP_Container img').length).to.equal(0, `${tmpRoute}: record text must not become an element.`);
					}
				}, fDone);
			});

		test(
			'a refused Save then Cancel shows the stored record; an accepted Save then View shows the saved one',
			(fDone) =>
			{
				buildHarness(async (pPict, pServer) =>
				{
					const tmpReadView = pPict.views['RSP-RecordSet-Read'];

					await navigate(pPict, '/PSRS/Book/View/book-1');
					Expect(pPict.AppData.BookDetails.Title).to.equal('A Book');

					// Edit, type a value (the form marshals it into AppData), and the API refuses the Save.
					await navigate(pPict, '/PSRS/Book/Edit/book-1');
					pPict.AppData.BookDetails.Title = 'Refused Title';
					pServer.RefuseWrites = true;
					let tmpSaveError = null;
					try
					{
						await tmpReadView.save();
					}
					catch (pError)
					{
						tmpSaveError = pError;
					}
					Expect(tmpSaveError, 'The refused Save should reject.').to.be.an('error');

					await paintRecordPage(pPict, () => tmpReadView.cancel());
					Expect(pPict.AppData.BookDetails.Title).to.equal('A Book', 'Cancel after a refused Save should show the record as stored.');
					Expect(document.querySelector('#PRSP_Container h1.prsp-read-title').textContent.trim()).to.equal('A Book');

					// Edit again; this time the API accepts the Save, and View shows the saved record.
					await navigate(pPict, '/PSRS/Book/Edit/book-1');
					pPict.AppData.BookDetails.Title = 'Saved Title';
					pServer.RefuseWrites = false;
					const tmpRequestsBeforeSave = pServer.Requests.length;
					await paintRecordPage(pPict, () => tmpReadView.save());
					Expect(pPict.AppData.BookDetails.Title).to.equal('Saved Title', 'View after an accepted Save should show the saved record.');
					Expect(document.querySelector('#PRSP_Container h1.prsp-read-title').textContent.trim()).to.equal('Saved Title');
					Expect(pServer.Requests.slice(tmpRequestsBeforeSave).some((pRequest) => /^GET .*GUIDBook~EQ~book-1/.test(pRequest)), 'The View after a Save should read the record again.').to.equal(true);
				}, fDone);
			});

		test(
			'a Basic page after a tabbed page runs no tabs, and a View tab renders with a callback',
			(fDone) =>
			{
				buildHarness(async (pPict) =>
				{
					const tmpReadView = pPict.views['RSP-RecordSet-Read'];
					const tmpExtraRender = sinon.spy(pPict.views['Author-Extra-View'], 'renderAsync');
					const tmpWarn = sinon.spy(pPict.log, 'warn');

					await navigate(pPict, '/PSRS/Author/View/author-1');
					Expect(tmpReadView.tabs.map((pTab) => pTab.Hash)).to.deep.equal([ 'Record', 'Extra' ]);
					Expect(tmpExtraRender.callCount).to.equal(1, 'The View tab should render once on its own page.');
					Expect(tmpExtraRender.firstCall.args.some((pArgument) => (typeof pArgument === 'function')), 'The View tab should pass a callback.').to.equal(true);
					Expect(tmpWarn.getCalls().some((pCall) => /without a valid callback/.test(String(pCall.args[0]))), 'No "without a valid callback" warning.').to.equal(false);

					await navigate(pPict, '/PSRS/Book/View/book-1');
					Expect(tmpReadView.tabs).to.deep.equal([], 'A Basic page has no tabs.');
					Expect(tmpExtraRender.callCount).to.equal(1, 'The Author page\'s tab must not render again on the Book page.');
				}, fDone);
			});
	}
);
