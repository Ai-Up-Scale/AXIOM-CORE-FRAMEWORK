/**
 * @file GlobalDistress.js
 * @description Governs the Empathy/Rescue calculations. Evaluates the Free Energy
 * deltas of nearby external agents. If a peer is in a state of high surprisal 
 * (distress), it overrides local pragmatic goals to enact a rescue policy.
 */

export class GlobalDistress {
    /**
     * @constructor
     * Initializes the Global Distress module.
     * @param {number} distressThreshold - The FE delta required to trigger empathy.
     * @param {number} maxRescueRange - The maximum topological distance to care about.
     */
    constructor(distressThreshold = 2.5, maxRescueRange = 200.0) {
        this.distressThreshold = distressThreshold;
        this.maxRescueRange = maxRescueRange;
    }

    /**
     * @method evaluateEmpathyResponse
     * Analyzes nearby agents to determine if an empathic override is mathematically required.
     * 
     * @param {Array<Object>} neighborhood - Array of nearby agents: { id, distance, freeEnergy }
     * @param {number} ownFreeEnergy - This agent's current Free Energy.
     * @returns {Object|null} The rescue target vector, or null if no rescue is needed.
     */
    evaluateEmpathyResponse(neighborhood, ownFreeEnergy) {
        if (!Array.isArray(neighborhood) || neighborhood.length === 0) return null;
        const ownFE = Number.isFinite(Number(ownFreeEnergy)) ? Number(ownFreeEnergy) : 0;
        let highestDistress = 0;
        let rescueTarget = null;

        neighborhood.forEach(peer => {
            if (!peer || typeof peer !== 'object') return;
            const dist = Number(peer.distance);
            const peerFE = Number(peer.freeEnergy);
            if (!Number.isFinite(dist) || !Number.isFinite(peerFE)) return;

            if (dist <= this.maxRescueRange) {
                const feDelta = peerFE - ownFE;

                // If the peer's Free Energy is significantly worse than our own
                if (feDelta > this.distressThreshold && feDelta > highestDistress) {
                    highestDistress = feDelta;
                    rescueTarget = peer;
                }
            }
        });

        if (rescueTarget) {
            return {
                status: 'EMPATHIC_OVERRIDE',
                targetId: rescueTarget.id,
                rescueVectorMultiplier: parseFloat((1.5 + (highestDistress / 10.0)).toFixed(3))
            };
        }

        return null; // Normal operation
    }
}
