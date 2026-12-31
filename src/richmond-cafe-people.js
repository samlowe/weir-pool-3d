/*
 * The customers at the tables of the cafe just upstream of Richmond Bridge, all of them sitting. They are moved by src/table-company.js,
 * like those on the terraces by Teddington's weir pool.
 */
WeirPool.richmondCafePeople = WeirPool.tableCompany.createCustomers({
  name: "richmond-cafe-people",
  seed: 1777,
  listPatrons() {
    const { line, ...cafe } = WeirPool.RICHMOND_BRIDGE_CAFE;
    const [corner, end] = line;
    const along = end.map((value, i) => value - corner[i]);
    return WeirPool.tableCompany.placePatrons({ corner, along, height: 0, ...cafe });
  },
});
