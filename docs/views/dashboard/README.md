# Dashboard View

The Dashboard view provides a configurable, manifest-driven interface for displaying record sets with enhanced visualization and computed columns.

## Overview

The Dashboard view extends the list functionality with support for manifests that define computed columns, custom cell rendering, and dynamic data transformation. It's ideal for analytics, reporting, and complex data displays.

## Routes

| Route | Description |
|-------|-------------|
| `/PSRS/:RecordSet/Dashboard` | Default dashboard |
| `/PSRS/:RecordSet/Dashboard/:Offset` | Dashboard with offset |
| `/PSRS/:RecordSet/Dashboard/:Offset/:PageSize` | Dashboard with pagination |
| `/PSRS/:RecordSet/Dashboard/FilteredTo/:FilterString` | Dashboard with filter |
| `/PSRS/:RecordSet/SpecificDashboard/:DashboardHash` | Named dashboard |
| `/PSRS/:RecordSet/SpecificDashboard/:DashboardHash/:Offset/:PageSize` | Named dashboard with pagination |

## Configuration

```javascript
const recordSetConfig = {
    RecordSet: 'Sales',
    Title: 'Sales Dashboard',

    // Use manifest-based dashboard
    RecordSetDashboardManifestOnly: true,
    RecordSetDashboardDefaultManifest: 'SalesOverview',
    RecordSetDashboardManifests: ['SalesOverview', 'SalesByRegion', 'TopSellers']
};
```

## Dashboard Manifests

Manifests define the dashboard structure, columns, and computed values:

```javascript
const dashboardManifest = {
    Scope: 'SalesOverview',
    TitleTemplate: 'Sales Dashboard - {~D:Record.RecordSet~}',

    Descriptors: {
        ProductName: {
            Hash: 'ProductName',
            Name: 'Product',
            PictDashboard: {
                ValueTemplate: '{~RecordText:D:Record.Payload.ProductName~}'
            }
        },
        Revenue: {
            Hash: 'Revenue',
            Name: 'Revenue',
            PictDashboard: {
                ValueTemplate: '{~Dollars:Record.Payload.Revenue~}'
            }
        },
        GrowthRate: {
            Hash: 'GrowthRate',
            Name: 'Growth in %',
            PictDashboard: {
                // Worked out for each record
                Equation: 'ROUND((Revenue - LastRevenue) / LastRevenue * 100, 1)'
            }
        }
    }
};
```

The columns are the descriptors that have a `PictDashboard`. Put the manifest under `Manifests` in the pict settings, with its `Scope` as the key.

## Specific Dashboards

Use the `SpecificDashboard` route to render a named dashboard:

```javascript
// Navigate to specific dashboard
pict.providers.RecordSetRouter.pictRouter.navigate('/PSRS/Sales/SpecificDashboard/SalesByRegion');

// With pagination
pict.providers.RecordSetRouter.pictRouter.navigate('/PSRS/Sales/SpecificDashboard/TopSellers/0/50');
```

## Child Views

The Dashboard view uses these child views:

| View | Purpose |
|------|---------|
| `PRSP-Dashboard-HeaderDashboard` | Dashboard header actions |
| `PRSP-Dashboard-Title` | Dashboard title |
| `PRSP-Filters` | Filter controls |
| `PRSP-Dashboard-PaginationTop` | Top pagination |
| `PRSP-Dashboard-RecordList` | Record table |
| `PRSP-Dashboard-RecordListHeader` | Table headers |
| `PRSP-Dashboard-RecordListEntry` | Table rows |
| `PRSP-Dashboard-PaginationBottom` | Bottom pagination |

## Dynamic Solver

The Dashboard view integrates with `DynamicRecordsetSolver` to compute values:

```javascript
// Solver is called automatically during render
pict.providers.DynamicRecordsetSolver.solveDashboard(manifest, records);
```

This processes each record, running solvers defined in the manifest to populate computed fields.

## Column Definition

### Simple Columns

```javascript
Descriptors: {
    Name: {
        Hash: 'Name',
        Name: 'Name',
        PictDashboard: {
            ValueTemplate: '{~RecordText:D:Record.Payload.Name~}'
        }
    }
}
```

### Computed Columns

```javascript
Descriptors: {
    Total: {
        Hash: 'Total',
        Name: 'Total',
        PictDashboard: {
            Equation: 'Price * Quantity'
        }
    }
}
```

### Custom Rendering

```javascript
Descriptors: {
    Status: {
        Hash: 'Status',
        Name: 'Status',
        PictDashboard: {
            ValueTemplate: /*html*/`
                <span class="badge badge-{~RecordText:D:Record.Payload.Status~}">
                    {~RecordText:D:Record.Payload.Status~}
                </span>
            `
        }
    }
}
```

A `ValueTemplate` is written as HTML. `{~RecordText:D:…~}` writes the field as text when the app has [`RecordSetEscapeText`](https://github.com/fable-retold/pict-section-recordset#text-as-text) on. Without that option it writes what `{~D:…~}` writes, which is HTML. For a field that holds HTML to be drawn, use `{~D:…~}`.

## Lifecycle Hooks

```javascript
class CustomDashboardView extends viewRecordSetDashboard {
    onBeforeRenderList(pRecordListData) {
        // Add custom data processing
        // Compute totals, add summary rows, etc.
        return pRecordListData;
    }

    dynamicallyGenerateColumns(pRecordListData) {
        // Customize auto-generated columns
        return super.dynamicallyGenerateColumns(pRecordListData);
    }
}
```

## Templates

| Template Hash | Purpose |
|---------------|---------|
| `PRSP-Dashboard-Template` | Main dashboard container |
| `PRSP-Dashboard-Template-Record` | Record template |

## Filter Integration

Dashboards support the same filtering as List views:

```javascript
// With filter
'/PSRS/Sales/Dashboard/FilteredTo/FBV~Region~EQ~North'

// With filter experience (serialized filter state)
'/PSRS/Sales/Dashboard/FilterExperience/eyJmaWx0ZXJzIjpbXX0='
```

## Decorated Records

The Dashboard uses `getDecoratedRecords` instead of `getRecords`, which allows providers to add computed or transformed data:

```javascript
// In provider
async getDecoratedRecords(pFilter) {
    const records = await this.getRecords(pFilter);

    // Add decorations
    records.Records = records.Records.map(record => ({
        ...record,
        DisplayStatus: this.getStatusLabel(record.Status),
        FormattedDate: this.formatDate(record.CreatedDate)
    }));

    return records;
}
```

## Example Usage

```javascript
// Navigate to default dashboard
pict.providers.RecordSetRouter.pictRouter.navigate('/PSRS/Sales/Dashboard');

// Navigate to specific dashboard
pict.providers.RecordSetRouter.pictRouter.navigate('/PSRS/Sales/SpecificDashboard/TopSellers');

// Access the dashboard view
const dashboardView = pict.views['RSP-RecordSet-Dashboard'];

// Render programmatically
const config = pict.PictSectionRecordSet.recordSetProviderConfigurations['Sales'];
await dashboardView.renderDashboard(config, 'RSP-Provider-Sales', '', '', 0, 100);

// Render specific dashboard
await dashboardView.renderSpecificDashboard(
    'TopSellers',
    config,
    'RSP-Provider-Sales',
    '',     // filterString
    '',     // filterExperience
    0,      // offset
    50      // pageSize
);
```

## Data Structure

The dashboard provides this data structure to templates:

```javascript
{
    Title: 'Sales Dashboard',
    RecordSet: 'Sales',
    RecordSetConfiguration: { ... },
    RenderDestination: '#PRSP_Container',
    DashboardHash: 'TopSellers',      // For specific dashboards
    FilterString: '',
    Records: { Records: [...] },
    TotalRecordCount: { Count: 500 },
    RecordSchema: { properties: { ... } },
    GUIDAddress: 'GUIDSales',
    TableCells: [
        {
            Key: 'ProductName',
            DisplayName: 'Product',
            ManifestHash: 'Default',
            PictDashboard: { ValueTemplate: '...' }
        }
    ],
    // Pagination data...
}
```

## Multiple Dashboards

Configure multiple dashboards for different views of the same data:

```javascript
const recordSetConfig = {
    RecordSet: 'Sales',
    RecordSetDashboardManifests: ['Overview', 'ByRegion', 'ByProduct', 'TimeSeries']
};

// Register the manifests. Each one is found under its `Scope`: 'Overview', 'ByRegion', 'ByProduct' and 'TimeSeries'.
pict.PictSectionRecordSet.addManifest(overviewManifest);
pict.PictSectionRecordSet.addManifest(regionManifest);
pict.PictSectionRecordSet.addManifest(productManifest);
pict.PictSectionRecordSet.addManifest(timeSeriesManifest);
```

Then navigate between them:

```javascript
// Overview
'/PSRS/Sales/SpecificDashboard/Overview'

// By Region
'/PSRS/Sales/SpecificDashboard/ByRegion'

// By Product
'/PSRS/Sales/SpecificDashboard/ByProduct'
```
