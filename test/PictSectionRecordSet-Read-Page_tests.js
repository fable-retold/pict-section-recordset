/*
	Record page (RSP-RecordSet-Read) tests, driven through the router against the real MeadowEndpoints
	providers and pict's EntityProvider cache, with a stand-in for the REST API:
	- RecordSetEscapeText: the heading reads as text, and the page has no comment that a record's text could end
	- RecordSetReadFreshRecord: the page always shows what is stored, and what was typed stays on the page
	- RecordSetReadSuppressEditButton and RecordSetReadSuppressDeleteButton: the page leaves the button off
	Each option is off unless it is set, and the page is then as it was before there were any.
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

// What a record's text would need to break out of a comment and become an element.
const HOSTILE_TEXT = '--><img src=x onerror=alert(1)>';

// The same for a GUID, which is also written into the script of a button.
const HOSTILE_GUID = `');window.HIT=1;('"><img src=x>`;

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

/**
 * @param {Record<string, any>} [pBookSettings] - Settings to add to the Book record set.
 * @param {Record<string, any>} [pAppSettings] - Settings to add to the app.
 * @return {Record<string, any>}
 */
function buildSettings(pBookSettings, pAppSettings)
{
	const fRecordSet = (pEntity, pExtra) => Object.assign(
		{
			RecordSet: pEntity,
			RecordSetType: 'MeadowEndpoint',
			RecordSetMeadowEntity: pEntity,
			RecordSetURLPrefix: '/1.0/',
			RecordSetSchema: SCHEMAS[pEntity],
		}, pExtra || {});
	return Object.assign(
		{
			Product: 'RecordPageTest',
			DefaultRecordSetConfigurations:
			[
				fRecordSet('Book', pBookSettings),
				fRecordSet('Author', { ReadLayout: 'Tab', RecordSetReadTabs: [ { Type: 'View', View: 'Author-Extra-View', Title: 'Extra' } ] }),
			],
		}, pAppSettings || {});
}

/**
 * Stand in for the REST API behind the record providers. GETs answer the Schema, Count and GUID-filtered
 * page reads a record page makes from pServer.Rows; a PUT replaces the row, or fails the way a transport
 * error does while pServer.RefuseWrites is set. Every request is logged on pServer.Requests, and answered
 * after pServer.AnswerAfter milliseconds.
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
			}, pServer.AnswerAfter);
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
			}, pServer.AnswerAfter);
		});
	}
}

/**
 * Boot the app, install the stand-in API and the Author page's extra tab view, then hand over to the
 * (async) test body.
 * @param {(pPict: any, pServer: Record<string, any>) => Promise<void>} fReady - The test body.
 * @param {(pError?: Error) => void} fDone - Mocha completion callback.
 * @param {Record<string, any>} [pBookSettings] - Settings to add to the Book record set.
 * @param {Record<string, any>} [pAppSettings] - Settings to add to the app.
 */
function buildHarness(fReady, fDone, pBookSettings, pAppSettings)
{
	let _Pict = new libPict(buildSettings(pBookSettings, pAppSettings));
	_Pict.LogNoisiness = 0;
	let _Application = new DoNothingApplication(_Pict, {});
	// Pict.safeLoadPictApplication sets this in a real app; the record page's forms read its options.
	_Pict.PictApplication = _Application;
	_Application.testDone = () =>
	{
		const tmpServer = { Rows: buildRows(), Requests: [], RefuseWrites: false, AnswerAfter: 0 };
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

/** @return {Array<string>} The buttons the record page offers, as they read, in the order they are drawn. */
function offeredButtons()
{
	return Array.from(document.querySelectorAll('.record-button-bar button:not(.record-button-bar-hidden)'))
		.filter((pButton) => (window.getComputedStyle(pButton).display !== 'none'))
		.map((pButton) => pButton.textContent.trim());
}

/**
 * Resolve once nothing has been asked of the stand-in API, and nothing has changed on the page, for a while.
 * @param {Record<string, any>} pServer
 * @return {Promise<void>}
 */
async function settled(pServer)
{
	const fLook = () => `${ pServer.Requests.length } ${ document.body.innerHTML }`;
	let tmpBefore = null;
	for (let tmpQuiet = 0; tmpQuiet < 5;)
	{
		await new Promise((fResolve) => setTimeout(fResolve, pServer.AnswerAfter + 10));
		const tmpNow = fLook();
		tmpQuiet = (tmpNow === tmpBefore) ? (tmpQuiet + 1) : 0;
		tmpBefore = tmpNow;
	}
}

/** @param {Record<string, any>} pServer @return {number} How often the stand-in API was asked for the first book itself. */
function bookReads(pServer)
{
	return pServer.Requests.filter((pRequest) => /^GET .*GUIDBook~EQ~book-1/.test(pRequest) && !/Count/.test(pRequest)).length;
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

		for (const tmpEscaped of [ false, true ])
		{
			test(
				tmpEscaped ? 'with RecordSetEscapeText, a record\'s text is text everywhere on the page, in the Basic and the Tab layout' : 'the heading is written as HTML, and the page has its data in a comment, in the Basic and the Tab layout',
				(fDone) =>
				{
					buildHarness(async (pPict) =>
					{
						for (const tmpRoute of [ '/PSRS/Book/View/book-2', '/PSRS/Author/View/author-1' ])
						{
							await navigate(pPict, tmpRoute);
							const tmpTitle = document.querySelector('#PRSP_Container h1.prsp-read-title');
							Expect(tmpTitle, `${tmpRoute}: the record page should have painted its header.`).to.not.equal(null);
							Expect(tmpTitle.textContent.trim()).to.equal(tmpEscaped ? HOSTILE_TEXT : '-->', tmpRoute);
							Expect(document.querySelectorAll('#PRSP_Container h1 img').length).to.equal(tmpEscaped ? 0 : 1, tmpRoute);
							Expect(/<!--\s*\{"RecordSet":/.test(document.getElementById('PRSP_Container').innerHTML)).to.equal(!tmpEscaped, tmpRoute);
							if (tmpEscaped)
							{
								Expect(document.querySelectorAll('#PRSP_Container img').length).to.equal(0, `${tmpRoute}: no text of the record may become an element.`);
							}
						}
					}, fDone, {}, tmpEscaped ? { RecordSetEscapeText: true } : {});
				});
		}

		test(
			'with RecordSetEscapeText, a heading the app sets itself is written as the app set it',
			(fDone) =>
			{
				buildHarness(async (pPict) =>
				{
					const tmpReadView = pPict.views['RSP-RecordSet-Read'];
					tmpReadView.onBeforeRenderRead = (pData) => Object.assign(pData, { DisplayTitle: '<em>Our own</em>' });
					await navigate(pPict, '/PSRS/Book/View/book-2');
					Expect(document.querySelector('#PRSP_Container h1.prsp-read-title em').textContent).to.equal('Our own');
				}, fDone, {}, { RecordSetEscapeText: true });
			});

		test(
			'Edit after View takes the record from the entity provider\'s cache',
			(fDone) =>
			{
				buildHarness(async (pPict, pServer) =>
				{
					await navigate(pPict, '/PSRS/Book/View/book-1');
					await navigate(pPict, '/PSRS/Book/Edit/book-1');
					Expect(bookReads(pServer)).to.equal(1);
				}, fDone);
			});

		for (const tmpLayout of [ 'Basic', 'Tab', 'Split' ])
		{
			test(
				`with RecordSetEscapeText, the GUID and the names of the users are text in the ${ tmpLayout } layout, and Copy copies the GUID as it is`,
				(fDone) =>
				{
					buildHarness(async (pPict, pServer) =>
					{
						pServer.Rows.Book.push({ IDBook: 3, GUIDBook: HOSTILE_GUID, Title: 'A Third Book', CreatingIDUser: 5, UpdatingIDUser: 5, CreateDate: '2026-01-01T00:00:00.000Z', UpdateDate: '2026-02-01T00:00:00.000Z' });
						sinon.stub(pPict.EntityProvider, 'getEntity').callsFake((pEntity, pID, fCallback) => setTimeout(() => fCallback(null, { IDUser: pID, NameFirst: 'Ann', NameLast: HOSTILE_TEXT }), 0));
						await navigate(pPict, `/PSRS/Book/View/${ encodeURIComponent(HOSTILE_GUID) }`);

						Expect(document.querySelectorAll('#PRSP_Container img').length).to.equal(0);
						Expect(document.querySelector('.prsp-audit-line strong').textContent).to.equal(`Ann ${ HOSTILE_TEXT }`);
						Expect(Array.from(document.querySelectorAll('.prsp-audit-guid code')).map((pElement) => pElement.textContent)).to.deep.equal([ '3', HOSTILE_GUID ]);

						const tmpCopied = [];
						pPict.views['RSP-RecordSet-Read'].copyValue = (pValue) => tmpCopied.push(pValue);
						const fCopy = () => document.querySelectorAll('.prsp-audit-copy').forEach((pButton) => new Function('_Pict', pButton.getAttribute('onclick'))(pPict));
						fCopy();
						Expect(tmpCopied).to.deep.equal([ '3', HOSTILE_GUID ]);
						Expect(window.HIT).to.equal(undefined);

						await navigate(pPict, '/PSRS/Book/View/nobody');
						fCopy();
						Expect(tmpCopied.slice(2)).to.deep.equal([ '', '' ], 'There is nothing to copy without a record.');
					}, fDone, { ReadLayout: tmpLayout, RecordSetReadTabs: [] }, { RecordSetEscapeText: true });
				});
		}

		// Somebody opens a record, does not wait for it, and goes on. What is on the page then stays there.
		const GONE_ON =
		[
			{ To: 'another record', Route: '/PSRS/Book/View/book-2', Shows: () => Expect(document.querySelector('#PRSP_Container h1.prsp-read-title').textContent.trim()).to.equal('Another Book') },
			{ To: 'the list', Route: '/PSRS/Book/List', Shows: () => Expect(document.querySelectorAll('#PRSP_List_Table').length).to.equal(1) },
		];
		for (const tmpCase of GONE_ON)
		{
			test(
				`with RecordSetReadFreshRecord, a record that comes late leaves ${ tmpCase.To } on the page`,
				(fDone) =>
				{
					buildHarness(async (pPict, pServer) =>
					{
						pServer.Rows.Book[1].Title = 'Another Book';
						// The first opening also reads the columns, which would hold up the second one just the same.
						await navigate(pPict, '/PSRS/Book/View/book-2');
						pServer.AnswerAfter = 60;
						pPict.providers.RecordSetRouter.navigate('/PSRS/Book/View/book-1');
						await new Promise((fResolve) => setTimeout(fResolve, 10));
						pServer.AnswerAfter = 0;
						pPict.providers.RecordSetRouter.navigate(tmpCase.Route);
						await new Promise((fResolve) => setTimeout(fResolve, 120));
						await settled(pServer);
						tmpCase.Shows();
						Expect((pPict.AppData.BookDetails || {}).Title).to.not.equal('A Book', 'Nor may it become the record that Delete and Save work on.');
					}, fDone, { RecordSetReadFreshRecord: true });
				});
		}

		test(
			'with RecordSetReadFreshRecord, what was typed stays when an earlier reading of the same record comes late',
			(fDone) =>
			{
				buildHarness(async (pPict, pServer) =>
				{
					await navigate(pPict, '/PSRS/Book/View/book-2');
					pServer.AnswerAfter = 60;
					pPict.providers.RecordSetRouter.navigate('/PSRS/Book/Edit/book-1');
					await new Promise((fResolve) => setTimeout(fResolve, 10));
					pServer.AnswerAfter = 0;
					await navigate(pPict, '/PSRS/Book/View/book-2');
					await navigate(pPict, '/PSRS/Book/Edit/book-1');
					pPict.AppData.BookDetails.Title = 'Typed Title';
					await new Promise((fResolve) => setTimeout(fResolve, 120));
					await settled(pServer);
					Expect(pPict.AppData.BookDetails.Title).to.equal('Typed Title');
				}, fDone, { RecordSetReadFreshRecord: true });
			});

		test(
			'with RecordSetReadFreshRecord, a tab opened while the record is being read opens, and an app can draw a record at an address of its own',
			(fDone) =>
			{
				buildHarness(async (pPict, pServer) =>
				{
					pServer.AnswerAfter = 30;
					pPict.providers.RecordSetRouter.navigate('/PSRS/Author/View/author-1');
					await new Promise((fResolve) => setTimeout(fResolve, 10));
					pPict.providers.RecordSetRouter.navigate('/PSRS/Author/View/author-1/Extra');
					await settled(pServer);
					Expect(document.querySelector('.psrs-tab-body.is-active .author-extra').textContent).to.equal('More about this author');

					pPict.providers.RecordSetRouter.navigate('/PSRS/Author/List');
					await settled(pServer);
					const tmpReadView = pPict.views['RSP-RecordSet-Read'];
					tmpReadView.layoutType = 'Basic';
					tmpReadView.tabs = [];
					tmpReadView.renderRead(Object.assign({}, pPict.PictSectionRecordSet.recordSetProviderConfigurations.Book, { GUIDRecord: 'book-1' }), 'RSP-Provider-Book', 'book-1');
					await settled(pServer);
					Expect(document.querySelector('#PRSP_Container h1.prsp-read-title').textContent.trim()).to.equal('A Book');
				}, fDone, {}, { RecordSetReadFreshRecord: true });
			});

		test(
			'with RecordSetReadFreshRecord, an app\'s own address can open the page through its handler, and the page stays away once the user has left that address',
			(fDone) =>
			{
				buildHarness(async (pPict, pServer) =>
				{
					pPict.providers.PictRouter.addRoute('/MyBook/:Which', (pMatch) =>
						pPict.views['RSP-RecordSet-Read'].handleRecordSetReadRoute({ data: { RecordSet: 'Book', GUIDRecord: pMatch.data.Which } }));
					pServer.AnswerAfter = 30;
					pPict.providers.RecordSetRouter.navigate('/MyBook/book-1');
					await settled(pServer);
					Expect(document.querySelector('#PRSP_Container h1.prsp-read-title').textContent.trim()).to.equal('A Book');

					pPict.providers.RecordSetRouter.navigate('/MyBook/book-2');
					await new Promise((fResolve) => setTimeout(fResolve, 10));
					pPict.providers.RecordSetRouter.navigate('/PSRS/Author/List');
					await settled(pServer);
					Expect(document.querySelectorAll('#PRSP_Container h1.prsp-read-title').length).to.equal(0);
					Expect(document.querySelectorAll('#PRSP_List_Table').length).to.equal(1);
				}, fDone, {}, { RecordSetReadFreshRecord: true });
			});

		for (const tmpFresh of [ false, true ])
		{
			test(
				`a record that cannot be read ${ tmpFresh ? 'is said to be so in a toast, with RecordSetReadFreshRecord' : 'is an error, and no toast' }`,
				(fDone) =>
				{
					buildHarness(async (pPict) =>
					{
						const tmpToasts = [];
						pPict.views['Pict-Section-Modal'] = { toast: (pMessage) => tmpToasts.push(pMessage) };
						pPict.providers['RSP-Provider-Book'].getRecordByGUID = async () => { throw new Error('The server is gone.'); };
						const tmpError = await pPict.views['RSP-RecordSet-Read'].renderRead(pPict.PictSectionRecordSet.recordSetProviderConfigurations.Book, 'RSP-Provider-Book', 'book-1').then(() => null, (pError) => pError);
						Expect(tmpError.message).to.equal('The server is gone.');
						Expect(tmpToasts).to.deep.equal(tmpFresh ? [ 'Could not read the record: The server is gone.' ] : []);
					}, fDone, {}, { RecordSetReadFreshRecord: tmpFresh });
				});
		}

		for (const [ tmpWhere, tmpBookSettings, tmpAppSettings ] of [ [ 'on the record set', { RecordSetReadFreshRecord: true }, {} ], [ 'in the app\'s settings', {}, { RecordSetReadFreshRecord: true } ] ])
		{
			test(
				`with RecordSetReadFreshRecord ${ tmpWhere }, a failed Save then Cancel shows the stored record, and an accepted Save then View the saved one`,
				(fDone) =>
				{
					buildHarness(async (pPict, pServer) =>
					{
						const tmpReadView = pPict.views['RSP-RecordSet-Read'];

						await navigate(pPict, '/PSRS/Book/View/book-1');
						Expect(pPict.AppData.BookDetails.Title).to.equal('A Book');

						// Edit, type a value (the form marshals it into AppData), and the Save fails.
						await navigate(pPict, '/PSRS/Book/Edit/book-1');
						Expect(bookReads(pServer)).to.equal(2, 'Every opening of the page reads the record.');
						pPict.AppData.BookDetails.Title = 'Typed Title';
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
						Expect(tmpSaveError, 'The failed Save should reject.').to.be.an('error');

						await paintRecordPage(pPict, () => tmpReadView.cancel());
						Expect(pPict.AppData.BookDetails.Title).to.equal('A Book', 'Cancel after a failed Save should show the record as stored.');
						Expect(document.querySelector('#PRSP_Container h1.prsp-read-title').textContent.trim()).to.equal('A Book');

						// Typed and not saved at all: no other reader of the entity provider's cache gets to see it either.
						await navigate(pPict, '/PSRS/Book/Edit/book-1');
						pPict.AppData.BookDetails.Title = 'Never Saved';
						const tmpCached = await new Promise((fResolve, fReject) => pPict.providers['RSP-Provider-Book'].entityProvider.getEntity('Book', 1, (pError, pRecord) => (pError ? fReject(pError) : fResolve(pRecord))));
						Expect(tmpCached.Title).to.equal('A Book');

						// This time the API accepts the Save, and View shows the saved record.
						pPict.AppData.BookDetails.Title = 'Saved Title';
						pServer.RefuseWrites = false;
						const tmpReadsBeforeSave = bookReads(pServer);
						await paintRecordPage(pPict, () => tmpReadView.save());
						Expect(pPict.AppData.BookDetails.Title).to.equal('Saved Title', 'View after an accepted Save should show the saved record.');
						Expect(document.querySelector('#PRSP_Container h1.prsp-read-title').textContent.trim()).to.equal('Saved Title');
						Expect(bookReads(pServer)).to.equal(tmpReadsBeforeSave + 1, 'The View after a Save should read the record again.');
					}, fDone, tmpBookSettings, tmpAppSettings);
				});
		}

		for (const [ tmpWith, tmpAppSettings ] of [ [ 'no option', {} ], [ 'every option about writes and texts', { RecordSetRejectRefusedWrites: true, RecordSetReadFreshRecord: true, RecordSetEscapeText: true } ] ])
		{
			test(
				`with ${ tmpWith }, two quick clicks on Save end on the saved record`,
				(fDone) =>
				{
					buildHarness(async (pPict, pServer) =>
					{
						const tmpReadView = pPict.views['RSP-RecordSet-Read'];
						await navigate(pPict, '/PSRS/Book/Edit/book-1');
						pPict.AppData.BookDetails.Title = 'Saved Title';
						pServer.AnswerAfter = 30;
						// The second click comes while the first save is still under way.
						const tmpSaves = [ tmpReadView.save() ];
						await new Promise((fResolve) => setTimeout(fResolve, 10));
						tmpSaves.push(tmpReadView.save());
						await Promise.all(tmpSaves);
						await settled(pServer);
						Expect(document.querySelector('#PRSP_Container h1.prsp-read-title').textContent.trim()).to.equal('Saved Title');
						Expect(offeredButtons()).to.deep.equal([ 'Edit', 'Delete' ], 'The page should be out of the edit form.');
						Expect(pServer.Rows.Book[0].Title).to.equal('Saved Title');
					}, fDone, {}, tmpAppSettings);
				});

			test(
				`with ${ tmpWith }, another record opened while a save is under way stays open`,
				(fDone) =>
				{
					buildHarness(async (pPict, pServer) =>
					{
						const tmpReadView = pPict.views['RSP-RecordSet-Read'];
						pServer.Rows.Book[1].Title = 'Another Book';
						await navigate(pPict, '/PSRS/Book/Edit/book-1');
						pPict.AppData.BookDetails.Title = 'Saved Title';
						pServer.AnswerAfter = 30;
						const tmpSave = tmpReadView.save();
						pPict.providers.RecordSetRouter.navigate('/PSRS/Book/View/book-2');
						await tmpSave;
						await settled(pServer);
						Expect(document.querySelector('#PRSP_Container h1.prsp-read-title').textContent.trim()).to.equal('Another Book');
						Expect(offeredButtons()).to.deep.equal([ 'Edit', 'Delete' ]);
						Expect(pServer.Rows.Book.map((pRow) => pRow.Title)).to.deep.equal([ 'Saved Title', 'Another Book' ]);
					}, fDone, {}, tmpAppSettings);
				});
		}

		const BUTTON_SETTINGS =
		[
			{ Name: 'neither option', Settings: {}, Offered: [ 'Edit', 'Delete' ] },
			{ Name: 'both options for the app, and switched off for the record set', Settings: { RecordSetReadSuppressEditButton: false, RecordSetReadSuppressDeleteButton: false }, AppSettings: { RecordSetReadSuppressEditButton: true, RecordSetReadSuppressDeleteButton: true }, Offered: [ 'Edit', 'Delete' ] },
			{ Name: 'both options for the app', Settings: {}, AppSettings: { RecordSetReadSuppressEditButton: true, RecordSetReadSuppressDeleteButton: true }, Offered: [] },
			{ Name: 'RecordSetReadSuppressEditButton', Settings: { RecordSetReadSuppressEditButton: true }, Offered: [ 'Delete' ] },
			{ Name: 'RecordSetReadSuppressDeleteButton', Settings: { RecordSetReadSuppressDeleteButton: true }, Offered: [ 'Edit' ] },
			{ Name: 'both options, as text', Settings: { RecordSetReadSuppressEditButton: 'true', RecordSetReadSuppressDeleteButton: 'true' }, Offered: [] },
		];
		for (const tmpLayout of [ 'Basic', 'Tab', 'Split' ])
		{
			for (const tmpCase of BUTTON_SETTINGS)
			{
				test(
					`${ tmpLayout } layout, ${ tmpCase.Name }: the record page offers ${ tmpCase.Offered.join(' and ') || 'no button' }`,
					(fDone) =>
					{
						buildHarness(async (pPict) =>
						{
							await navigate(pPict, '/PSRS/Book/View/book-1');
							Expect(offeredButtons()).to.deep.equal(tmpCase.Offered);
							Expect(document.querySelectorAll('.psrs-tab-body.is-active').length).to.equal((tmpLayout === 'Basic') ? 0 : 1, 'The page should paint to its end, which opens the first tab.');

							// The option is about the button: the edit form still opens by its address, and saves.
							await navigate(pPict, '/PSRS/Book/Edit/book-1');
							Expect(offeredButtons()).to.deep.equal([ 'Cancel', 'Save' ]);

							await navigate(pPict, '/PSRS/Book/ViewDeleted/book-1');
							Expect(offeredButtons()).to.deep.equal([], 'A deleted record is read-only.');
						}, fDone, Object.assign({ ReadLayout: tmpLayout, RecordSetReadTabs: [] }, tmpCase.Settings), tmpCase.AppSettings);
					});
			}
		}

		test(
			'a button bar of the app\'s own draws its own buttons, the page shows the ones for the mode it is in, and an option leaves out its own',
			(fDone) =>
			{
				buildHarness(async (pPict) =>
				{
					const fButton = (pName) => `<button id="PRSP-Read-${ pName }Button" type="button">Our ${ pName }</button>`;
					pPict.TemplateProvider.addTemplate('PRSP-Read-RecordButtonBar-Template', `<div class="record-button-bar">${ [ 'Edit', 'Save', 'Cancel' ].map(fButton).join('') }</div>`);

					await navigate(pPict, '/PSRS/Book/View/book-1');
					Expect(offeredButtons()).to.deep.equal([ 'Our Edit' ]);
					await navigate(pPict, '/PSRS/Book/Edit/book-1');
					Expect(offeredButtons()).to.deep.equal([ 'Our Save', 'Our Cancel' ]);

					pPict.PictSectionRecordSet.recordSetProviderConfigurations.Book.RecordSetReadSuppressEditButton = true;
					await navigate(pPict, '/PSRS/Book/View/book-1');
					Expect(offeredButtons()).to.deep.equal([]);
				}, fDone);
			});
	}
);
