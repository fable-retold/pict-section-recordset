# Record Providers

Record providers handle all data operations for your record sets.

## Provider Types

### RecordSetProviderBase

The base class for creating custom record providers:

```javascript
const libRecordSetProviderBase = require('pict-section-recordset').RecordSetProviderBase;

class MyRecordProvider extends libRecordSetProviderBase
{
    constructor(pFable, pOptions, pServiceHash)
    {
        super(pFable, pOptions, pServiceHash);
    }

    // Get a single record by ID
    async getRecord(pIDOrGuid)
    {
        // Fetch record from your data source
        return this.fetchFromDatabase(pIDOrGuid);
    }

    // The record page and the edit form look a record up by its GUID
    async getRecordByGUID(pGUID)
    {
        return this.fetchFromDatabase(pGUID);
    }

    // The columns, for the list, the record page and the forms
    async getRecordSchema()
    {
        return {
            title: 'User',
            type: 'object',
            required: [],
            properties:
            {
                IDUser: { type: 'integer' },
                GUIDUser: { type: 'string' },
                Name: { type: 'string', title: 'Name' }
            }
        };
    }

    // Get multiple records with filtering
    async getRecords(pFilter)
    {
        // Fetch records with filter applied
        return { Records: await this.queryDatabase(pFilter) };
    }

    // How many records the filter finds in all, for the pager
    async getRecordSetCount(pFilter)
    {
        return { Count: await this.countInDatabase(pFilter) };
    }

    // Create a new record
    async createRecord(pRecord)
    {
        return this.insertIntoDatabase(pRecord);
    }

    // Update an existing record
    async updateRecord(pRecord)
    {
        return this.updateInDatabase(pRecord);
    }

    // Delete a record
    async deleteRecord(pRecord)
    {
        return this.deleteFromDatabase(pRecord);
    }
}

module.exports = MyRecordProvider;
```

Every method returns a promise. When a write is not done, reject: the pages take anything else for done. With [`RecordSetRejectRefusedWrites`](https://github.com/fable-retold/pict-section-recordset#refused-writes) they also show the error's `message` to the user.

### RecordSetProviderMeadowEndpoints

Provider for Meadow REST API endpoints:

```javascript
const libMeadowProvider = require('pict-section-recordset').RecordSetProviderMeadowEndpoints;

// The provider automatically handles:
// - GET /Entity/{id} - Get single record
// - GET /Entities/FilteredTo/{filter}/0/100 - Get filtered records
// - POST /Entity - Create record
// - PUT /Entity - Update record
// - DELETE /Entity/{id} - Delete record
```

A create, update or delete that the API refuses resolves with the API's answer, so check it for an `Error`. With [`RecordSetRejectRefusedWrites`](https://github.com/fable-retold/pict-section-recordset#refused-writes) it rejects instead.

## Filter Object

When fetching records, you can pass a filter object:

```javascript
const filter = {
    // The filters that are on for this record set apply too. Without it, those of the record set that is called like the entity do.
    RecordSet: 'User',

    // Entity name (can override for LiteExtended, etc.)
    Entity: 'User',

    // Meadow-style filter string
    FilterString: 'FBV~Name~EQ~John',

    // Pagination
    Offset: 0,
    PageSize: 25,

    // Faceting for search
    Facets: {
        ReturnRecords: true,
        Fields: ['Status', 'Department'],
        Ranges: [
            {
                Field: 'CreatedDate',
                Start: '2020-01-01',
                End: '2025-12-31',
                Gap: 'YEAR'
            }
        ]
    }
};

provider.getRecords(filter).then((result) => {
    console.log(result.Records);  // Array of records
    console.log(result.Facets);   // Facet counts
});
```

## Provider Configuration

```javascript
const providerConfig = {
    ProviderIdentifier: 'MyRecordProvider',

    // Auto-initialize with application
    AutoInitialize: true,
    AutoInitializeOrdinal: 1,

    // Don't solve with app (records loaded on demand)
    AutoSolveWithApp: false
};
```

## Registering Providers

The pages of a record set ask the provider that is called `RSP-Provider-` and the record set's name. Give the record set `"RecordSetType": "Custom"`, and add your provider under that name, with the entity and the record set among its options:

```javascript
pict.addProvider('RSP-Provider-User', Object.assign({ Entity: 'User', RecordSet: 'User' }, providerConfig), MyRecordProvider);
```

## Using with Meadow Endpoints

The Meadow provider can auto-generate configuration from schema:

```javascript
// Fetch schema from Meadow endpoint
fetch('/1.0/User/Schema')
    .then(response => response.json())
    .then(schema => {
        // Use schema to configure the record set
        app.configureFromSchema(schema);
    });
```
