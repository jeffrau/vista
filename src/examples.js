// The examples (examples/), named by their formulas: find-gamma's eight MCIFs and vista's own, made from
// their papers' numbers (tools/oracle/example_mcifs.py: MAGNDATA's are not ours to give); then CIFs from the
// Crystallography Open Database (public domain; each file keeps COD's header and its source's citation) and the Protein
// Data Bank's 1BNA (public domain), with hydrogens added (the user's). Shown in two groups, the nonmagnetic first and
// then the magnetic (the MCIFs; the user's).
export const magnetic = example => example.file.endsWith('.mcif');
export const EXAMPLES = [
  { file: '01_MnF2_collinear.mcif', name: 'MnF<sub>2</sub>' },
  { file: '02_MnTe_collinear.mcif', name: 'MnTe' },
  { file: '03_Mn3Ge_ideal_120deg.mcif', name: 'Mn<sub>3</sub>Ge' },
  { file: '04_FeF3_pyrochlore_AIAO.mcif', name: 'FeF<sub>3</sub>' },
  { file: '05_CoTa3S6_tetrahedral_tripleQ.mcif', name: 'CoTa<sub>3</sub>S<sub>6</sub>' },
  { file: '06_Cr2O3_collinear.mcif', name: 'Cr<sub>2</sub>O<sub>3</sub>' },
  { file: '07_MnO_typeII_cubic.mcif', name: 'MnO' },
  { file: '08_Gd3_Ru095Rh005_4_Al12_circular_helix.mcif',
    name: 'Gd<sub>3</sub>(Ru<sub>0.95</sub>Rh<sub>0.05</sub>)<sub>4</sub>Al<sub>12</sub>' },
  { file: '09_Er2Ti2O7_psi2.mcif', name: 'Er<sub>2</sub>Ti<sub>2</sub>O<sub>7</sub>' },
  { file: '10_KCeS2_stripe.mcif', name: 'KCeS<sub>2</sub>' },
  { file: '11_RuCl3_zigzag.mcif', name: 'RuCl<sub>3</sub>' },
  { file: '12_Fe3O4_ferrimagnet.mcif', name: 'Fe<sub>3</sub>O<sub>4</sub>' },
  { file: '13_MnBi2Te4_Atype.mcif', name: 'MnBi<sub>2</sub>Te<sub>4</sub>' },
  { file: '14_Tb2Sn2O7_ordered_spin_ice.mcif', name: 'Tb<sub>2</sub>Sn<sub>2</sub>O<sub>7</sub>' },
  { file: '15_La2CuO4_weak_ferromagnet.mcif', name: 'La<sub>2</sub>CuO<sub>4</sub>' },
  { file: '16_Co3Sn2S2_kagome_ferromagnet.mcif', name: 'Co<sub>3</sub>Sn<sub>2</sub>S<sub>2</sub>' },
  { file: '17_CrI3_ferromagnet.mcif', name: 'CrI<sub>3</sub>' },
  { file: 'COD_2104737_Si.cif', name: 'Si' },
  { file: 'COD_9011577_graphite.cif', name: 'Graphite' },
  { file: 'COD_1000041_NaCl.cif', name: 'NaCl' },
  { file: 'COD_1000053_MgO.cif', name: 'MgO' },
  { file: 'COD_2300112_ZnO.cif', name: 'ZnO' },
  { file: 'COD_1534781_TiO2_rutile.cif', name: 'TiO<sub>2</sub>' },
  { file: 'COD_2100858_BaTiO3.cif', name: 'BaTiO<sub>3</sub>' },
  { file: 'COD_1526860_SiO2_quartz.cif', name: 'SiO<sub>2</sub>' },
  { file: 'COD_2300296_ZrO2_baddeleyite.cif', name: 'ZrO<sub>2</sub>' },
  { file: 'COD_1547350_calcite.cif', name: 'CaCO<sub>3</sub>' },
  { file: 'COD_9010754_olivine.cif', name: '(Mg,Fe)<sub>2</sub>SiO<sub>4</sub>' },
  { file: 'COD_9015208_ice_Ih.cif', name: 'Ice Ih' },
  { file: 'COD_9008253_CuSO4_5H2O.cif', name: 'CuSO<sub>4</sub>·5H<sub>2</sub>O' },
  { file: 'COD_2103307_glycine.cif', name: 'C<sub>2</sub>H<sub>5</sub>NO<sub>2</sub>' },
  { file: 'COD_2242434_caffeine_gallic_acid.cif', name: 'Caffeine–Gallic Acid' },
  { file: 'PDB_1BNA_DNA.cif', name: 'B-DNA Dodecamer' },
];
