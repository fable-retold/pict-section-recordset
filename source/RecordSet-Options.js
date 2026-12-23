/**
 * The options that change what this module does. Each is off until an app asks for it, so an app that takes a new version
 * and asks for nothing works as it did before. The README lists them under "Options".
 */

/**
 * Whether an option is on. The record set's own configuration decides when it says anything, true or false; otherwise the
 * app's settings do.
 *
 * @param {any} pPict - The pict instance, for the app's settings.
 * @param {string} pOption - The option, e.g. 'RecordSetReadFreshRecord'.
 * @param {Record<string, any>|string} [pRecordSet] - The record set's configuration, or its name. Left out for an option that
 *   only the whole app can have.
 * @return {boolean}
 */
function isOptedIn(pPict, pOption, pRecordSet)
{
	const tmpConfiguration = (typeof pRecordSet === 'string') ? pPict.PictSectionRecordSet?.recordSetProviderConfigurations?.[pRecordSet] : pRecordSet;
	const tmpOwn = tmpConfiguration?.[pOption];
	const tmpValue = (tmpOwn === undefined) ? pPict.settings?.[pOption] : tmpOwn;
	return (tmpValue === true) || (tmpValue === 'true');
}

/**
 * Something a record says, for a place in a page's markup: as it is, or escaped for an app with RecordSetEscapeText, so that
 * it shows as it was typed.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pValue - The value.
 * @return {any}
 */
function recordText(pPict, pValue)
{
	if (!isOptedIn(pPict, 'RecordSetEscapeText'))
	{
		return pValue;
	}
	return String(pValue).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * The error a write ends in, or null when it was done.
 *
 * Without a readable answer there is an error already. A refusal is an answer like any other, though, to the RestClient and in
 * part to pict's entity provider. With RecordSetRejectRefusedWrites, one of these counts as a refusal:
 *  - a status above 299, which is how meadow-endpoints refuses;
 *  - an `Error` in an answer that has no ID of the record, which is how it refuses with `SendErrorStatusCodes: false`.
 *
 * @param {any} pPict - The pict instance.
 * @param {Record<string, any>|string} pRecordSet - The configuration or the name of the record set the write is for.
 * @param {() => string} fGetIDField - Gives the name of the ID of what was written. Asked only when that matters.
 * @param {any} pError - The error, if there was one.
 * @param {any} pResponse - The HTTP response, if there was one and it is known.
 * @param {any} pBody - The answer, parsed.
 * @return {any} For a refusal, an Error with the API's reason as its message and the HTTP status in StatusCode.
 */
function getWriteFailure(pPict, pRecordSet, fGetIDField, pError, pResponse, pBody)
{
	if (!isOptedIn(pPict, 'RecordSetRejectRefusedWrites', pRecordSet))
	{
		return pError || null;
	}
	const tmpStatus = pResponse?.statusCode;
	const tmpIsRefusal = (tmpStatus > 299) || (!!pBody?.Error && !(fGetIDField() in pBody));
	// An error that comes with a readable answer was made from it, by pict or by a RestClient hook of the app's: that one stays.
	if (!tmpIsRefusal || (pError && pBody))
	{
		return pError || null;
	}
	// restify's own errors, for a route it does not have or a body it cannot read, give the reason in `message`.
	const tmpReason = [ pBody?.Error, pBody?.message ].find((pReason) => pReason && (typeof pReason === 'string'));
	/** @type {Error & { StatusCode?: number }} */
	const tmpRefusal = new Error(tmpReason || `the server answered HTTP ${ tmpStatus }`);
	tmpRefusal.StatusCode = (tmpStatus > 299) ? tmpStatus : pBody.StatusCode;
	return tmpRefusal;
}

module.exports = { isOptedIn, recordText, getWriteFailure };
