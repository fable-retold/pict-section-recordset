/*
	RecordSetRejectRefusedWrites: a write the API refuses does not count as done.

	- the MeadowEndpoints provider's createRecord, updateRecord and deleteRecord reject with the API's reason and status
	- a refused Save stays in the edit or create form with what was typed, and a toast says why
	- a refused Delete stays on the record page, and bulk delete counts the record as failed; a toast says why

	Without the option a refusal resolves with the API's answer, which apps look at themselves, and the pages go on.

	The API here is a small HTTP server on a free local port, so the module's own RestClient reads its answers: a
	refusal is an answer like any other to it, with no error set and the status on the response.
*/

const libBrowserEnv = require('browser-env');
const libHTTP = require('http');

const Chai = require('chai');
const Expect = Chai.expect;

const libPict = require('pict');
const libPictSectionModal = require('pict-section-modal');

const libPictSectionRecordSet = require('../source/Pict-Section-RecordSet.js');
const libMeadowEndpointsProvider = require('../source/providers/RecordSet-RecordProvider-MeadowEndpoints.js');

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

const BOOK_SCHEMA =
{
	title: 'Book', type: 'object', required: [],
	properties:
	{
		IDBook: { type: 'integer' },
		GUIDBook: { type: 'string' },
		Title: { type: 'string', title: 'Title' },
	},
	MeadowSchema:
	{
		Scope: 'Book', DefaultIdentifier: 'IDBook',
		Schema:
		[
			{ Column: 'IDBook', Type: 'AutoIdentity' },
			{ Column: 'GUIDBook', Type: 'AutoGUID' },
			{ Column: 'Title', Type: 'String' },
		],
	},
};

const REASON = 'You do not have rights to do that.';

// How servers say no, and what the provider should make of it.
const REFUSALS =
[
	{ From: 'meadow-endpoints', Status: 403, Body: { Error: REASON, StatusCode: 403 }, Message: REASON, StatusCode: 403 },
	{ From: 'meadow-endpoints, set to send its errors with a 200', Status: 200, Body: { Error: REASON, StatusCode: 403 }, Message: REASON, StatusCode: 403 },
	{ From: 'restify', Status: 404, Body: { code: 'ResourceNotFound', message: '/1.0/Book does not exist' }, Message: '/1.0/Book does not exist', StatusCode: 404 },
	{ From: 'a proxy, with a page of its own', Status: 502, Body: '<html><h1>502 Bad Gateway</h1></html>', Message: 'the server answered HTTP 502', StatusCode: 502 },
	{ From: 'a server that gives no reason', Status: 500, Body: {}, Message: 'the server answered HTTP 500', StatusCode: 500 },
];

/**
 * Answer one request the way meadow-endpoints does for a Book table.
 * @param {any} pAPI
 * @param {string} pMethod
 * @param {string} pURL
 * @param {Record<string, any>} pBody
 * @return {{ Status: number, Body: any }}
 */
function answerRequest(pAPI, pMethod, pURL, pBody)
{
	const tmpID = (pMethod === 'DELETE') ? Number(pURL.split('/').pop()) : pBody.IDBook;
	const tmpRefusal = (pMethod !== 'GET') && pAPI.Refuse(pMethod, tmpID);
	if (tmpRefusal)
	{
		return tmpRefusal;
	}
	switch (pMethod)
	{
		case 'POST':
			pAPI.Rows.push(Object.assign({ IDBook: pAPI.Rows.length + 1, GUIDBook: `book-${ pAPI.Rows.length + 1 }` }, pBody));
			return { Status: 200, Body: pAPI.Rows[pAPI.Rows.length - 1] };
		case 'PUT':
			return { Status: 200, Body: Object.assign(pAPI.Rows.find((pRow) => pRow.IDBook === tmpID), pBody) };
		case 'DELETE':
			pAPI.Rows = pAPI.Rows.filter((pRow) => pRow.IDBook !== tmpID);
			return { Status: 200, Body: { Count: 1 } };
		default:
		{
			const tmpGUID = (/~GUIDBook~EQ~([^~/]+)/.exec(pURL) || [])[1];
			const tmpRows = pAPI.Rows.filter((pRow) => !tmpGUID || (pRow.GUIDBook === tmpGUID));
			return { Status: 200, Body: /\/Count(\/|\?|$)/.test(pURL) ? { Count: tmpRows.length } : tmpRows };
		}
	}
}

/**
 * Start the stand-in API. Rows is its Book table; Refuse(pMethod, pIDBook) may return the { Status, Body } it answers a write with.
 * @return {Promise<any>}
 */
function startAPI()
{
	const tmpAPI = { Rows: [], Refuse: () => null, URLPrefix: '', Server: null };
	tmpAPI.Server = libHTTP.createServer((pRequest, pResponse) =>
	{
		let tmpText = '';
		pRequest.on('data', (pChunk) => { tmpText += pChunk; });
		pRequest.on('end', () =>
		{
			const tmpAnswer = answerRequest(tmpAPI, pRequest.method, decodeURIComponent(pRequest.url), tmpText ? JSON.parse(tmpText) : {});
			pResponse.statusCode = tmpAnswer.Status;
			pResponse.end((typeof tmpAnswer.Body === 'string') ? tmpAnswer.Body : JSON.stringify(tmpAnswer.Body));
		});
	});
	return new Promise((fResolve) => tmpAPI.Server.listen(0, '127.0.0.1', () =>
	{
		tmpAPI.URLPrefix = `http://127.0.0.1:${ tmpAPI.Server.address().port }/1.0/`;
		fResolve(tmpAPI);
	}));
}

/**
 * Boot a record set app on the stand-in API, with the modal section registered, then hand over to the (async) test body.
 * @param {any} pAPI
 * @param {Record<string, any>} pRecordSetOptions - Options for the Book record set.
 * @param {(pPict: any) => Promise<void>} fReady - The test body.
 * @return {Promise<void>}
 */
function withApp(pAPI, pRecordSetOptions, fReady)
{
	const _Pict = new libPict(
		{
			Product: 'RefusedWritesTest',
			DefaultRecordSetConfigurations:
			[
				Object.assign({ RecordSet: 'Book', RecordSetType: 'MeadowEndpoint', RecordSetMeadowEntity: 'Book', RecordSetURLPrefix: pAPI.URLPrefix, RecordSetSchema: BOOK_SCHEMA, RecordSetAllowBulkDelete: true }, pRecordSetOptions),
			],
		});
	_Pict.LogNoisiness = 0;
	const _Application = new DoNothingApplication(_Pict, {});
	_Pict.PictApplication = _Application;
	_Pict.addView('Pict-Section-Modal', libPictSectionModal.default_configuration, libPictSectionModal);
	return new Promise((fResolve, fReject) =>
	{
		_Application.testDone = () => Promise.resolve().then(() => fReady(_Pict)).then(fResolve, fReject);
		_Application.initialize();
	}).finally(() => _Pict.views['Pict-Section-Modal'].dismissToasts());
}

/**
 * Wait until fCheck passes, or fail with pMessage.
 * @param {() => any} fCheck
 * @param {string} pMessage
 * @return {Promise<void>}
 */
async function eventually(fCheck, pMessage)
{
	const tmpStop = Date.now() + 1000;
	while (!fCheck())
	{
		if (Date.now() > tmpStop)
		{
			throw new Error(pMessage);
		}
		await new Promise((fResolve) => setTimeout(fResolve, 5));
	}
}

/**
 * Click a button by running its onclick, which jsdom does not do here. Nobody waits for what a button's onclick
 * returns, so neither does this.
 * @param {any} pPict
 * @param {string} pButtonID
 */
function click(pPict, pButtonID)
{
	new Function('_Pict', document.getElementById(pButtonID).getAttribute('onclick'))(pPict);
}

/**
 * Type a title into the form that is open, the way its input's onchange hands it over.
 * @param {any} pPict
 * @param {string} pTitle
 * @return {any} The input.
 */
function typeTitle(pPict, pTitle)
{
	const tmpInput = document.querySelector('#PRSP_Container input[name="Title"]');
	tmpInput.value = pTitle;
	pPict.views['PictSectionForm-DefaultSection'].dataChanged('Book-Title');
	return tmpInput;
}

/** @return {Array<string>} The text of the toasts on the page. */
function toasts()
{
	return Array.from(document.querySelectorAll('.pict-modal-toast-message')).map((pElement) => pElement.textContent);
}

/**
 * @param {Promise<any>} pPromise
 * @return {Promise<any>} What it rejects with, or null when it resolves.
 */
function rejectionOf(pPromise)
{
	return pPromise.then(() => null, (pError) => pError);
}

suite
(
	'PictSectionRecordSet Refused Writes',
	() =>
	{
		let _API;

		// Promise rejections nobody handled: a browser reports each as an uncaught error. A Save button waits for nothing, so
		// that is where its failed save ends up. Mocha has a listener of its own, which fails the test that is running.
		let _Unhandled;
		let _Listeners;
		const fUnhandled = (pReason) => { _Unhandled.push(pReason.message); };

		setup(async () =>
		{
			_Unhandled = [];
			_Listeners = process.listeners('unhandledRejection');
			process.removeAllListeners('unhandledRejection');
			process.on('unhandledRejection', fUnhandled);
			libBrowserEnv({ url: 'http://localhost/' });
			document.body.innerHTML = '<div id="PRSP_Container"></div>';
			_API = await startAPI();
			_API.Rows =
			[
				{ IDBook: 1, GUIDBook: 'book-1', Title: 'A Book' },
				{ IDBook: 2, GUIDBook: 'book-2', Title: 'Another Book' },
			];
		});

		teardown((fDone) =>
		{
			process.removeListener('unhandledRejection', fUnhandled);
			_Listeners.forEach((fListener) => process.on('unhandledRejection', fListener));
			_API.Server.close(() => fDone());
			_API.Server.closeAllConnections();
		});

		suite
		(
			'Record provider',
			() =>
			{
				const RECORD = { IDBook: 1, GUIDBook: 'book-1', Title: 'A Book' };

				/**
				 * @param {boolean} pRejects - Whether the record set has the option.
				 * @param {Record<string, any>} [pAppSettings]
				 * @return {any}
				 */
				function buildProvider(pRejects, pAppSettings)
				{
					const _Pict = new libPict(Object.assign({ Product: 'RefusedWritesTest' }, pAppSettings || {}));
					_Pict.LogNoisiness = 0;
					return _Pict.addProvider('BooksProvider', Object.assign({ Entity: 'Book', URLPrefix: _API.URLPrefix }, pRejects ? { RecordSetRejectRefusedWrites: true } : {}), libMeadowEndpointsProvider);
				}

				for (const tmpWrite of [ 'createRecord', 'updateRecord', 'deleteRecord' ])
				{
					test(
						`${ tmpWrite } resolves with whatever the API answers, a refusal included`,
						async () =>
						{
							for (const tmpRefusal of REFUSALS.filter((pRefusal) => (typeof pRefusal.Body !== 'string')))
							{
								_API.Refuse = () => tmpRefusal;
								Expect(await buildProvider(false)[tmpWrite](RECORD)).to.deep.equal(tmpRefusal.Body, tmpRefusal.From);
							}
						});

					test(
						`with the option in the app's settings, ${ tmpWrite } rejects as well`,
						async () =>
						{
							_API.Refuse = () => REFUSALS[0];
							const tmpError = await rejectionOf(buildProvider(false, { RecordSetRejectRefusedWrites: true })[tmpWrite](RECORD));
							Expect(tmpError).to.be.an('error').with.property('StatusCode', 403);
						});

					for (const tmpRefusal of REFUSALS)
					{
						test(
							`with the option, ${ tmpWrite } rejects with the reason and the status: ${ tmpRefusal.From }`,
							async () =>
							{
								_API.Refuse = () => tmpRefusal;
								const tmpError = await rejectionOf(buildProvider(true)[tmpWrite](RECORD));
								Expect(tmpError, 'A refused write must reject.').to.be.an('error');
								Expect(tmpError.message).to.equal(tmpRefusal.Message);
								Expect(tmpError.StatusCode).to.equal(tmpRefusal.StatusCode);
							});
					}

					test(
						`${ tmpWrite } rejects with the RestClient's error when nothing answers, with and without the option`,
						async () =>
						{
							for (const tmpRejects of [ false, true ])
							{
								const tmpProvider = buildProvider(tmpRejects);
								tmpProvider.options.URLPrefix = 'http://127.0.0.1:1/1.0/';
								Expect(await rejectionOf(tmpProvider[tmpWrite](RECORD))).to.be.an('error').with.property('message').that.matches(/ECONNREFUSED/);
							}
						});

					test(
						`with the option, ${ tmpWrite } passes on an error an app's own RestClient hook made of the refusal`,
						async () =>
						{
							const tmpProvider = buildProvider(true);
							const tmpHookError = Object.assign(new Error('Said by the app.'), { StatusCode: 403 });
							for (const tmpMethod of [ 'postJSON', 'putJSON', 'delJSON' ])
							{
								tmpProvider.entityProvider.restClient[tmpMethod] = (pRequest, fCallback) => fCallback(tmpHookError, { statusCode: 403 }, { Error: REASON });
							}
							Expect(await rejectionOf(tmpProvider[tmpWrite](RECORD))).to.equal(tmpHookError);
						});
				}

				test(
					'with the option, a write that was done resolves with the answer, also for a record with an Error column of its own',
					async () =>
					{
						const tmpRecord = Object.assign({ Error: 'Page 3 is missing' }, RECORD);
						const tmpProvider = buildProvider(true);
						Expect(await tmpProvider.updateRecord(tmpRecord)).to.deep.equal(tmpRecord);
						Expect(await tmpProvider.createRecord({ Title: 'New', Error: 'Page 3 is missing' })).to.deep.equal({ IDBook: 3, GUIDBook: 'book-3', Title: 'New', Error: 'Page 3 is missing' });
						Expect(await tmpProvider.deleteRecord(tmpRecord)).to.deep.equal({ Count: 1 });
					});
			}
		);

		suite
		(
			'Pages',
			() =>
			{
				const fRefuseAll = () => ({ Status: 403, Body: { Error: REASON, StatusCode: 403 } });
				const REJECTS = { RecordSetRejectRefusedWrites: true };

				test(
					'without the option, the pages go on after a refused Save, Create and Delete',
					() => withApp(_API, {}, async (pPict) =>
					{
						_API.Refuse = fRefuseAll;
						pPict.views['Pict-Section-Modal'].confirm = async () => true;

						pPict.providers.RecordSetRouter.navigate('/PSRS/Book/Edit/book-1');
						await eventually(() => document.querySelector('#PRSP_Container input[name="Title"]')?.value === 'A Book', 'The edit form should open.');
						typeTitle(pPict, 'Typed Title');
						click(pPict, 'PRSP-Read-SaveButton');
						await eventually(() => document.getElementById('PRSP-Read-SaveButton')?.classList.contains('record-button-bar-hidden'), 'The record page should open.');
						Expect(document.querySelector('#PRSP_Container h1.prsp-read-title').textContent.trim()).to.equal('Typed Title');

						click(pPict, 'PRSP-Read-DeleteButton');
						await eventually(() => document.getElementById('PRSP_List_Table'), 'The list should open.');
						Expect(toasts()).to.deep.equal([ 'Record deleted' ]);

						pPict.providers.RecordSetRouter.navigate('/PSRS/Book/Create');
						await eventually(() => document.getElementById('PRSP-Create-SaveButton'), 'The create form should open.');
						click(pPict, 'PRSP-Create-SaveButton');
						await eventually(() => document.querySelector('#PRSP_Container h1.prsp-read-title')?.textContent.trim() === 'GUIDBook [undefined]', 'The new record\'s page should open.');
						Expect(_Unhandled).to.deep.equal([]);
					}));

				test(
					'with the option, a refused Save stays in the edit form with what was typed, and says why',
					() => withApp(_API, REJECTS, async (pPict) =>
					{
						pPict.providers.RecordSetRouter.navigate('/PSRS/Book/Edit/book-1');
						await eventually(() => document.querySelector('#PRSP_Container input[name="Title"]')?.value === 'A Book', 'The edit form should open.');
						const tmpInput = typeTitle(pPict, 'Typed Title');

						_API.Refuse = fRefuseAll;
						click(pPict, 'PRSP-Read-SaveButton');
						await eventually(() => toasts().length > 0, 'A toast should say that the save was refused.');
						Expect(toasts()).to.deep.equal([ `Could not save the record: ${ REASON }` ]);
						Expect(_Unhandled).to.deep.equal([ REASON ], 'An app that listens for uncaught errors hears of it, as of any failed save.');

						// Whoever does wait for save() learns that it was refused. The form is untouched by either attempt.
						const tmpError = await rejectionOf(pPict.views['RSP-RecordSet-Read'].save());
						Expect(tmpError, 'save() must not resolve for a refused save.').to.be.an('error').with.property('StatusCode', 403);
						Expect(document.body.contains(tmpInput), 'The edit form should still be the one that was typed in.').to.equal(true);
						Expect(tmpInput.value).to.equal('Typed Title');
						Expect(pPict.AppData.BookDetails.Title).to.equal('Typed Title');
						Expect(document.getElementById('PRSP-Read-SaveButton').classList.contains('record-button-bar-hidden')).to.equal(false, 'Save should still be offered.');

						// Once the API accepts it, the same form saves what was typed.
						_API.Refuse = () => null;
						click(pPict, 'PRSP-Read-SaveButton');
						await eventually(() => document.querySelector('#PRSP_Container h1.prsp-read-title')?.textContent.trim() === 'Typed Title', 'The record page should show the saved title.');
						Expect(_API.Rows[0].Title).to.equal('Typed Title');
					}));

				test(
					'with the option, a refused Create stays in the create form with what was typed, and says why',
					() => withApp(_API, REJECTS, async (pPict) =>
					{
						pPict.providers.RecordSetRouter.navigate('/PSRS/Book/Create');
						await eventually(() => document.querySelector('#PRSP_Container input[name="Title"]'), 'The create form should open.');
						const tmpInput = typeTitle(pPict, 'New Title');

						_API.Refuse = fRefuseAll;
						click(pPict, 'PRSP-Create-SaveButton');
						await eventually(() => toasts().length > 0, 'A toast should say that the create was refused.');
						Expect(toasts()).to.deep.equal([ `Could not save the record: ${ REASON }` ]);
						Expect(_Unhandled).to.deep.equal([ REASON ], 'An app that listens for uncaught errors hears of it, as of any failed save.');

						const tmpError = await rejectionOf(pPict.views['RSP-RecordSet-Create'].save());
						Expect(tmpError, 'save() must not resolve for a refused create.').to.be.an('error').with.property('StatusCode', 403);
						Expect(document.body.contains(tmpInput), 'The create form should still be the one that was typed in.').to.equal(true);
						Expect(tmpInput.value).to.equal('New Title');
						Expect(pPict.AppData.BookDetails.Title).to.equal('New Title');

						_API.Refuse = () => null;
						click(pPict, 'PRSP-Create-SaveButton');
						await eventually(() => document.querySelector('#PRSP_Container h1.prsp-read-title')?.textContent.trim() === 'New Title', 'The new record\'s page should open.');
						Expect(_API.Rows).to.have.length(3);
					}));

				test(
					'with the option, a refused Delete stays on the record page, and says why',
					() => withApp(_API, REJECTS, async (pPict) =>
					{
						pPict.views['Pict-Section-Modal'].confirm = async () => true;
						pPict.providers.RecordSetRouter.navigate('/PSRS/Book/View/book-1');
						await eventually(() => document.querySelector('#PRSP_Container h1.prsp-read-title'), 'The record page should open.');

						_API.Refuse = fRefuseAll;
						click(pPict, 'PRSP-Read-DeleteButton');
						await eventually(() => toasts().length > 0, 'A toast should say that the delete was refused.');
						Expect(toasts()).to.deep.equal([ `Could not delete the record: ${ REASON }` ]);
						Expect(document.querySelector('#PRSP_Container h1.prsp-read-title').textContent.trim()).to.equal('A Book');
					}));

				test(
					'with the option, bulk delete counts a refused record as failed, keeps it selected, and says why',
					() => withApp(_API, REJECTS, async (pPict) =>
					{
						const tmpBulkDelete = pPict.views['RSP-RecordSet-BulkDelete'];
						pPict.views['Pict-Section-Modal'].confirm = async () => true;
						pPict.providers.RecordSetRouter.navigate('/PSRS/Book/BulkDelete');
						await eventually(() => document.getElementById('Book_row_2'), 'The bulk delete screen should list the books.');
						tmpBulkDelete.toggleSelectAll();

						_API.Refuse = (pMethod, pIDBook) => ((pIDBook === 2) ? fRefuseAll() : null);
						await tmpBulkDelete.confirmBulkDelete();
						Expect(toasts()).to.deep.equal([ `Deleted 1, 1 failed (${ REASON }).` ]);
						Expect(_API.Rows.map((pRow) => pRow.IDBook)).to.deep.equal([ 2 ]);
						Expect(document.querySelectorAll('#PRSP_Container .is-selected[id^="Book_row_"]').length).to.equal(1, 'The refused record should still be listed and selected.');
					}));

				test(
					'with the option, bulk delete names each reason once, and stops after three',
					() => withApp(_API, REJECTS, async (pPict) =>
					{
						for (let i = 3; i <= 6; i++)
						{
							_API.Rows.push({ IDBook: i, GUIDBook: `book-${ i }`, Title: `Book ${ i }` });
						}
						const tmpBulkDelete = pPict.views['RSP-RecordSet-BulkDelete'];
						pPict.views['Pict-Section-Modal'].confirm = async () => true;
						pPict.providers.RecordSetRouter.navigate('/PSRS/Book/BulkDelete');
						await eventually(() => document.getElementById('Book_row_6'), 'The bulk delete screen should list the books.');

						// 1 and 2 are refused for one reason, the others each for their own.
						tmpBulkDelete.toggleSelectAll();
						_API.Refuse = (pMethod, pIDBook) => ({ Status: 409, Body: { Error: (pIDBook < 3) ? 'Checked out' : `Reserved ${ pIDBook }`, StatusCode: 409 } });
						await tmpBulkDelete.confirmBulkDelete();
						Expect(toasts()).to.deep.equal([ 'Deleted 0, 6 failed (Checked out; Reserved 3; Reserved 4; …).' ]);

						// A record whose related records could not be reassigned was not refused by the API, but it did fail.
						pPict.PictSectionRecordSet.repointRecordRelationships = async () => ({ failed: 1 });
						tmpBulkDelete._mode = 'Advanced';
						tmpBulkDelete._selected = { 1: true };
						tmpBulkDelete._replacement = { 1: 2 };
						await tmpBulkDelete.confirmBulkDelete();
						Expect(toasts()[1]).to.equal('Deleted 0, 1 failed (related records could not be reassigned).');
					}));

				for (const tmpRejects of [ true, false ])
				{
					test(
						`${ tmpRejects ? 'with the option on the record set' : 'without the option' }, "Reassign & delete" ${ tmpRejects ? 'keeps' : 'deletes' } a record whose related records were refused with a 200`,
						() => withApp(_API, tmpRejects ? REJECTS : {}, async (pPict) =>
						{
							pPict.providers.RecordSetDependentManager.addDependents('Book', [ { Entity: 'Chapter', FKField: 'IDBook', URLPrefix: _API.URLPrefix } ]);
							_API.Refuse = (pMethod) => ((pMethod === 'PUT') ? { Status: 200, Body: { Error: REASON, StatusCode: 403 } } : null);
							const tmpBulkDelete = pPict.views['RSP-RecordSet-BulkDelete'];
							pPict.views['Pict-Section-Modal'].confirm = async () => true;
							pPict.providers.RecordSetRouter.navigate('/PSRS/Book/BulkDelete');
							await eventually(() => document.getElementById('Book_row_2'), 'The bulk delete screen should list the books.');
							tmpBulkDelete._mode = 'Advanced';
							tmpBulkDelete._selected = { 1: true };
							tmpBulkDelete._replacement = { 1: 2 };
							await tmpBulkDelete.confirmBulkDelete();
							Expect(toasts()).to.deep.equal([ tmpRejects ? 'Deleted 0, 1 failed (related records could not be reassigned).' : 'Deleted 1.' ]);
							Expect(_API.Rows.map((pRow) => pRow.IDBook)).to.deep.equal(tmpRejects ? [ 1, 2 ] : [ 2 ]);
						}));
				}

				test(
					'with the option on one record set, a refusal is reported when the page is with another by then',
					() => withApp(_API, REJECTS, async (pPict) =>
					{
						const tmpReadView = pPict.views['RSP-RecordSet-Read'];
						const tmpCreateView = pPict.views['RSP-RecordSet-Create'];
						_API.Refuse = () => { tmpReadView.RecordSet = tmpCreateView.RecordSet = 'Shelf'; return fRefuseAll(); };
						pPict.providers.RecordSetRouter.navigate('/PSRS/Book/View/book-1');
						await eventually(() => document.querySelector('#PRSP_Container h1.prsp-read-title'), 'The record page should open.');

						Expect((await rejectionOf(tmpReadView.save())).message).to.equal(REASON);
						tmpReadView.RecordSet = 'Book';
						await tmpReadView._performDelete({ IDBook: 1 }, pPict.providers['RSP-Provider-Book']);
						tmpCreateView.RecordSet = 'Book';
						tmpCreateView.providerHash = 'RSP-Provider-Book';
						Expect((await rejectionOf(tmpCreateView.save())).message).to.equal(REASON);
						Expect(toasts()).to.deep.equal([ `Could not save the record: ${ REASON }`, `Could not delete the record: ${ REASON }`, `Could not save the record: ${ REASON }` ]);
					}));

				test(
					'without the option, bulk delete says how many failed, as it did',
					() => withApp(_API, {}, async (pPict) =>
					{
						const tmpBulkDelete = pPict.views['RSP-RecordSet-BulkDelete'];
						pPict.views['Pict-Section-Modal'].confirm = async () => true;
						pPict.providers.RecordSetRouter.navigate('/PSRS/Book/BulkDelete');
						await eventually(() => document.getElementById('Book_row_2'), 'The bulk delete screen should list the books.');
						tmpBulkDelete.toggleSelectAll();
						pPict.providers['RSP-Provider-Book'].deleteRecord = async () => { throw new Error('Not now.'); };
						await tmpBulkDelete.confirmBulkDelete();
						Expect(toasts()).to.deep.equal([ 'Deleted 0, 2 failed.' ]);

						// Whatever the provider rejects with, and with the two arguments a _toast() of the app's own knows.
						const tmpToasts = [];
						tmpBulkDelete._toast = (...pArguments) => tmpToasts.push(pArguments);
						pPict.providers['RSP-Provider-Book'].deleteRecord = async () => { throw Object.create(null); };
						await tmpBulkDelete.confirmBulkDelete();
						Expect(tmpToasts).to.deep.equal([ [ 'Deleted 0, 2 failed.', 'error' ] ]);
					}));

				test(
					'without the option, a Delete that failed is said to have, as it was',
					() => withApp(_API, {}, async (pPict) =>
					{
						pPict.views['Pict-Section-Modal'].confirm = async () => true;
						pPict.providers.RecordSetRouter.navigate('/PSRS/Book/View/book-1');
						await eventually(() => document.querySelector('#PRSP_Container h1.prsp-read-title'), 'The record page should open.');
						pPict.providers['RSP-Provider-Book'].deleteRecord = async () => { throw new Error('Not now.'); };
						click(pPict, 'PRSP-Read-DeleteButton');
						await eventually(() => toasts().length > 0, 'A toast should say that the delete failed.');
						Expect(toasts()).to.deep.equal([ 'Could not delete the record.' ]);
					}));
			}
		);
	}
);
