// The time a picture is taken at: real.html?clock=1798099373644. The clock runs on from there, so ages and "in 9 min" are those of the day the sample data was taken.
{
  const at = Number(new URLSearchParams(location.search).get('clock')); const Real = Date;
  if (at) { const off = at - Real.now(); globalThis.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + off])); } static now() { return Real.now() + off; } }; }
}
