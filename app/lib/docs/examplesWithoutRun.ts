/**
 * Examples that run in the browser but answer differently there than
 * DocumentDB 1.3 does, found by running all of them on both. They get no Run
 * button. `code` is a part of the example, with every run of white space
 * written as one space.
 */
export const withoutRun: { page: string; code: string; reason: string }[] = [
  { page: "reference/operators/accumulators/$bottomn.md", code: 'totalSales: "$sales.sale"', reason: "The server writes a missing field as null, the browser leaves it out" },
  { page: "reference/operators/accumulators/$median.md", code: "$median", reason: "The approximate median differs" },
  { page: "reference/operators/accumulators/$percentile.md", code: "$percentile", reason: "The approximate percentile differs" },
  { page: "reference/operators/accumulators/$stddevsamp.md", code: "$sample", reason: "The server answers null when no value is a number, the browser 0" },
  { page: "reference/operators/aggregation/$addfields.md", code: "$store.promotionEvents", reason: "The server rejects $size of a missing field" },
  { page: "reference/operators/aggregation/$bucketauto.md", code: "POWERSOF2", reason: "The browser does not round the boundaries to the series" },
  { page: "reference/operators/aggregation/$toint.md", code: '"72.0"', reason: "The server rejects this text as an integer" },
  { page: "reference/operators/aggregation/$unwind.md", code: "preserveNullAndEmptyArrays", reason: "The path leads through a list, which the server does not unwind" },
  { page: "reference/operators/arithmetic-expression/$trunc.md", code: '$trunc: ["$location.lat", 2]', reason: "The last digit differs for some values" },
  { page: "reference/operators/array-expression/$indexofarray.md", code: '"Bargain Blitz Days", 3, 5', reason: "The browser counts from the start of the range" },
  { page: "reference/operators/array-update/$push.md", code: "$setWindowFields", reason: "The browser adds null for a missing field, the server nothing" },
  { page: "reference/operators/bitwise-query/$bitsAllClear.md", code: "$bitsAllClear: [3, 4]", reason: "The browser also matches documents without the field" },
  { page: "reference/operators/bitwise-query/$bitsAnyClear.md", code: "$bitsAnyClear: [0, 5]", reason: "The browser also matches documents without the field" },
  { page: "reference/operators/date-expression/$datetrunc.md", code: 'unit: "week"', reason: "The server starts the week on another day" },
  { page: "reference/operators/element-query/$exists.md", code: "$slice: 1", reason: "The server returns the other fields too" },
  { page: "reference/operators/field-update/$mul.md", code: "1.1 }", reason: "The server counts a product of 0 as a change" },
  { page: "reference/operators/field-update/$mul.md", code: "0.8 }", reason: "The server counts a product of 0 as a change" },
  { page: "reference/operators/field-update/$mul.md", code: "1.25 }", reason: "The server counts a product of 0 as a change" },
  { page: "reference/operators/field-update/$mul.md", code: "0.915 }", reason: "The server counts a product of 0 as a change" },
  { page: "reference/operators/field-update/$rename.md", code: "updateMany( {}", reason: "The server adds an empty staff field to stores without one" },
  { page: "reference/operators/geospatial/$centersphere.md", code: "$centerSphere", reason: "The server measures around a sphere for coordinates that are out of range" },
  { page: "reference/operators/timestamp-expression/$tssecond.md", code: "$tsSecond", reason: "The server rejects a date where the browser reads one" },
  { page: "reference/operators/window-operators/$covariancepop.md", code: "$covariancePop", reason: "The server answers null when there is no value, the browser 0" },
  { page: "reference/operators/window-operators/$derivative.md", code: "$derivative", reason: "The server rejects the missing values" },
  { page: "reference/operators/window-operators/$linearfill.md", code: "$linearFill", reason: "The server adds null for a missing value, the browser leaves it out" },
];
