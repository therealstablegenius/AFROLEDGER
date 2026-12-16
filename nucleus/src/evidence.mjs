// Evidence policy: observations are not proof of permissions or safety.
export const EVIDENCE = Object.freeze({ confirmed: 'confirmed', potential: 'potential', unknown: 'unknown' });
export function evidencePoint(question, answer, evidence = EVIDENCE.unknown, sources = []) {
  if (!Object.values(EVIDENCE).includes(evidence)) throw new TypeError('Invalid evidence category');
  return { question, answer, evidence, level: evidence === EVIDENCE.confirmed ? 'ok' : 'caution', sources };
}
export function controllerFinding(ownerAddress, ownerReadSucceeded) {
  if (ownerAddress && !/^0x0{40}$/i.test(ownerAddress)) return evidencePoint('Who appears to control it?', 'The owner() call returned ' + ownerAddress + '. This identifies a reported owner address, not its permissions or the complete set of controllers. Other roles and upgrade controllers have not been determined.', EVIDENCE.confirmed, ['owner()']);
  return evidencePoint('Who appears to control it?', ownerReadSucceeded ? 'owner() returned the zero address. This does not establish that all administrative permissions are gone; other roles and upgrade controllers have not been determined.' : 'The standard owner could not be determined. This does not establish that the contract has no administrators.', EVIDENCE.unknown, ownerReadSucceeded ? ['owner()'] : []);
}
export function upgradeFinding(implementationAddress) {
  return implementationAddress ? evidencePoint('Can the code be replaced?', 'An implementation address was detected: ' + implementationAddress + '. This suggests a proxy or upgrade-related structure. Whether upgrades remain possible and who can authorize them have not been determined.', EVIDENCE.potential, ['implementation detection']) : evidencePoint('Can the code be replaced?', 'No implementation was detected by the available checks. Other proxy patterns or upgrade mechanisms may exist; fixed code has not been established.');
}
export function capabilityFinding(question, functionNames = []) {
  return functionNames.length ? evidencePoint(question, 'Potential capability indicated by function names: ' + functionNames.join(', ') + '. Function behavior, access restrictions, and current availability have not been verified.', EVIDENCE.potential, ['ABI function names']) : evidencePoint(question, 'No matching function name was detected. This does not establish that the capability is absent.');
}
export function explorerFinding(status) {
  if (status === 'verified') return evidencePoint('What did the explorer establish?', 'The explorer reports verified source code. Verification is not an audit or a safety guarantee.', EVIDENCE.confirmed, ['explorer response']);
  if (status === 'unverified') return evidencePoint('What did the explorer establish?', 'The explorer reports that source code is not verified. Contract behavior has not been established by this check.', EVIDENCE.confirmed, ['explorer response']);
  return evidencePoint('What did the explorer establish?', 'Explorer evidence was unavailable or inconclusive. Verification status is unknown.');
}
