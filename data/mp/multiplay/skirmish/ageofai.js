// Age of AI - Fair-Play Territory, Choke-Point, Muster & Counter-Siege Commander
// Inspired by Empire-Earth-Age-of-AI (GPL-3.0) integrated natively with Warzone 2100 C++20 tactical graph APIs.

const __AOA_INC = "/multiplay/skirmish/ageofai_includes/";

// Savegame-serialized mutable global state (all top-level mutable values use `var` per wz/saved-script-state)
var aoaBase = startPositions[me];
var grpBaseTrucks;
var grpExpandTrucks;
var grpScouts;
var grpMainArmy;
var grpReinforceHold;
var grpSiege;
var grpCounterSiege;
var grpVtols;

// Tactical state variables (persisted across save/load)
var aoaTerritoryPlan = null;
var aoaRingPlan = null;
var aoaMusterActive = false;
var aoaMusterPoint = null;
var aoaEconomyEmergency = false;
var aoaWaveLaunching = false;
var aoaWaveWaitStartedAt = 0;
var aoaCurrentRoute = [];
var aoaCurrentRouteIdx = 0;
var aoaCurrentTarget = null;
var aoaKnownEnemyPower = 0;
var aoaKnownEnemySeenAt = 0;
var aoaEnemyTankCount = 0;
var aoaEnemyCyborgCount = 0;
var aoaEnemyVtolCount = 0;
var aoaEnemyStructureMemory = {};
var aoaCounterSiegeUntil = 0;
var aoaCounterSiegeTargetId = -1;
var aoaLastAttackAlertTime = 0;
var aoaScoutSectorIndex = 0;
var aoaOilClaims = {};

const _AOA_STRUCTS = {
	factory: "A0LightFactory",
	cyborgFactory: "A0CyborgFactory",
	vtolFactory: "A0VTolFactory1",
	lab: "A0ResearchFacility",
	gen: "A0PowerGenerator",
	hq: "A0CommandCentre",
	vtolPad: "A0VtolPad",
	fuelDepot: "A0FuelDepot",
	derrick: "A0ResourceExtractor",
	repair: "A0RepairCentre3",
	uplink: "A0Sat-linkCentre",
	lassat: "A0LasSatCommand",
	wall: "A0HardcreteMk1Wall",
	gate: "A0HardcreteMk1Gate",
	powMod: "A0PowMod1",
	facMod: "A0FacMod1",
	resMod: "A0ResearchModule1"
};

const _AOA_BODIES_TANK = [
	"Body14SUP",
	"Body13SUP",
	"Body10MBT",
	"Body9REC",
	"Body11ABT",
	"Body6SUPP",
	"Body5REC",
	"Body1REC"
];

const _AOA_BODIES_FAST = [
	"Body7ABT",
	"Body6SUPP",
	"Body12SUP",
	"Body8MBT",
	"Body5REC",
	"Body4ABT",
	"Body1REC"
];

const _AOA_PROP_COMBAT = [
	"tracked01",
	"HalfTrack",
	"wheeled01"
];

const _AOA_PROP_FAST = [
	"hover01",
	"HalfTrack",
	"wheeled01"
];

const _AOA_WEAPONS_AT = [
	"RailGun3Mk1",
	"Missile-A-T",
	"RailGun2Mk1",
	"Rocket-HvyA-T",
	"Cannon6TwinAslt",
	"Cannon375mmMk1",
	"Cannon5VulcanMk1",
	"Cannon4AUTOMk1",
	"Rocket-LtA-T",
	"RailGun1Mk1",
	"Cannon2A-TMk1",
	"Rocket-Pod",
	"Cannon1Mk1",
	"MG3Mk1",
	"MG2Mk1",
	"MG1Mk1"
];

const _AOA_WEAPONS_AP = [
	"MG5TWINROTARY",
	"PlasmiteFlamer",
	"MG4ROTARYMk1",
	"Cannon5VulcanMk1",
	"Flame2",
	"MG3Mk1",
	"Flame1Mk1",
	"MG2Mk1",
	"MG1Mk1"
];

const _AOA_WEAPONS_SIEGE = [
	"Missile-MdArt",
	"Rocket-IDF",
	"Howitzer150Mk1",
	"Howitzer03-Rot",
	"Howitzer105Mk1",
	"Mortar3ROTARYMk1",
	"Mortar2Mk1",
	"Rocket-MRL",
	"Mortar1Mk1"
];

const _AOA_WEAPONS_AA = [
	"Missile-HvySAM",
	"Missile-LtSAM",
	"AAGun2Mk1Quad",
	"QuadRotAAGun",
	"AAGun2Mk1",
	"QuadMg1AAGun"
];

const _AOA_WEAPONS_VTOL = [
	"Missile-VTOL-AT",
	"Bomb5-VTOL-Plasmite",
	"RailGun2-VTOL",
	"Rocket-VTOL-HvyA-T",
	"Bomb2-VTOL-HvHE",
	"Cannon5Vulcan-VTOL",
	"Cannon4AUTO-VTOL",
	"Rocket-VTOL-LtA-T",
	"Bomb1-VTOL-LtHE",
	"Rocket-VTOL-Pod",
	"MG4ROTARY-VTOL",
	"MG3-VTOL"
];

const _AOA_DEFENSES_DIRECT = [
	"WallTower-Atmiss",
	"GuardTower-ATMiss",
	"WallTower-Rail3",
	"WallTower-Rail2",
	"WallTower-HvATrocket",
	"Emplacement-HvyATrocket",
	"WallTower-HPVcannon",
	"Emplacement-HPVcannon",
	"WallTower-TwinAssaultGun",
	"Wall-VulcanCan",
	"WallTower04",
	"WallTower06",
	"GuardTower5",
	"Wall-RotMg",
	"Pillbox-RotMG",
	"WallTower03",
	"WallTower02",
	"PillBox4",
	"GuardTower6",
	"WallTower01",
	"PillBox1",
	"GuardTower1"
];

const _AOA_DEFENSES_AA = [
	"P0-AASite-SAM2",
	"P0-AASite-SAM1",
	"AASite-QuadBof02",
	"WallTower-DoubleAAGun02",
	"AASite-QuadRotMg",
	"AASite-QuadBof",
	"WallTower-DoubleAAGun"
];

include(__AOA_INC + "intel.js");
include(__AOA_INC + "territory.js");
include(__AOA_INC + "economy.js");
include(__AOA_INC + "tactics.js");

function aoaPaceFactor()
{
	if (difficulty === EASY)
	{
		return 1.6;
	}
	if (difficulty === MEDIUM)
	{
		return 1.15;
	}
	return 1.0;
}

function aoaAssignDroidToGroup(droid)
{
	if (!droid)
	{
		return;
	}
	if (droid.droidType === DROID_CONSTRUCT)
	{
		if (groupSize(grpBaseTrucks) < 3)
		{
			groupAdd(grpBaseTrucks, droid);
		}
		else
		{
			groupAdd(grpExpandTrucks, droid);
		}
		return;
	}
	if (isVTOL(droid))
	{
		groupAdd(grpVtols, droid);
		return;
	}
	if (droid.droidType === DROID_SENSOR)
	{
		groupAdd(grpScouts, droid);
		return;
	}
	if (droid.hasIndirect)
	{
		groupAdd(grpSiege, droid);
		return;
	}
	if (groupSize(grpScouts) < 2 && droid.droidType === DROID_WEAPON && gameTime < 420000)
	{
		groupAdd(grpScouts, droid);
		return;
	}
	// Reinforcements gather at home first rather than trickling one-by-one into distant fights (mass.c GATHER)
	if (aoaMusterActive || aoaWaveLaunching)
	{
		groupAdd(grpReinforceHold, droid);
		const holdPt = aoaMusterPoint || aoaBase;
		orderDroidLoc(droid, DORDER_MOVE, holdPt.x, holdPt.y);
	}
	else
	{
		groupAdd(grpMainArmy, droid);
	}
}

function eventStartLevel()
{
	aoaBase = startPositions[me];
	aoaMusterPoint = { x: aoaBase.x, y: aoaBase.y };

	grpBaseTrucks = newGroup();
	grpExpandTrucks = newGroup();
	grpScouts = newGroup();
	grpMainArmy = newGroup();
	grpReinforceHold = newGroup();
	grpSiege = newGroup();
	grpCounterSiege = newGroup();
	grpVtols = newGroup();

	const initialDroids = enumDroid(me);
	for (let i = 0; i < initialDroids.length; ++i)
	{
		aoaAssignDroidToGroup(initialDroids[i]);
	}

	const pace = aoaPaceFactor();
	const offset = me * 90;

	queue("aoaRefreshTerritoryAndRing", 250 + offset);
	queue("aoaRunEconomyTick", 400 + offset);
	queue("aoaRunResearchTick", 600 + offset);

	setTimer("aoaUpdateIntelTick", Math.round(2200 * pace) + offset);
	setTimer("aoaRefreshTerritoryAndRing", Math.round(9000 * pace) + offset);
	setTimer("aoaRunEconomyTick", Math.round(1200 * pace) + offset);
	setTimer("aoaRunProductionTick", Math.round(1400 * pace) + offset);
	setTimer("aoaRunResearchTick", Math.round(3000 * pace) + offset);
	setTimer("aoaRunExpandAndFortifyTick", Math.round(1800 * pace) + offset);
	setTimer("aoaRunCounterSiegeTick", Math.round(2000 * pace) + offset);
	setTimer("aoaRunArmyTacticsTick", Math.round(2200 * pace) + offset);
	setTimer("aoaRunVtolTick", Math.round(2600 * pace) + offset);
}

function eventDroidBuilt(droid, structure)
{
	aoaAssignDroidToGroup(droid);
	if (droid && droid.droidType === DROID_CONSTRUCT)
	{
		aoaRunExpandAndFortifyTick();
	}
	else
	{
		aoaRunProductionTick();
	}
}

function eventStructureBuilt(structure, droid)
{
	if (!structure || structure.player !== me)
	{
		return;
	}
	if (structure.stattype === RESEARCH_LAB)
	{
		aoaRunResearchTick();
	}
	else if (structure.stattype === FACTORY || structure.stattype === CYBORG_FACTORY || structure.stattype === VTOL_FACTORY)
	{
		aoaRunProductionTick();
	}
	else if (structure.stattype === RESOURCE_EXTRACTOR && droid)
	{
		aoaMaybeGuardOutlyingDerrick(structure, droid);
	}
}

function eventResearched(research, structure, player)
{
	if (gameTime <= 300 || player !== me)
	{
		return;
	}
	aoaRunResearchTick();
}

function eventAttacked(victim, attacker)
{
	if (!victim || victim.player !== me || !attacker || allianceExistsBetween(me, attacker.player))
	{
		return;
	}
	if (gameTime < aoaLastAttackAlertTime + 1200)
	{
		return;
	}
	aoaLastAttackAlertTime = gameTime;

	// Only react to attackers we can honestly see or detect
	if (attacker.type === STRUCTURE && attacker.visible !== false)
	{
		aoaRecordEnemyStructure(attacker);
	}

	// Damaged mobile combat units pull back to repair rather than throwing away veterancy
	if (victim.type === DROID && victim.droidType === DROID_WEAPON && victim.health < 45)
	{
		aoaRetreatDamagedDroid(victim);
	}

	// Check if an artillery/mortar shooter is shelling us from outside defense reach (Counter-Siege)
	if (attacker.type === DROID && attacker.hasIndirect)
	{
		aoaTriggerImmediateCounterSiege(victim, attacker);
	}

	// Evaluate base emergency / Muster state
	if (distBetweenTwoPoints(victim.x, victim.y, aoaBase.x, aoaBase.y) <= 28)
	{
		aoaRespondToBaseAttack(victim, attacker);
	}
}

function eventDestroyed(obj)
{
	if (!obj)
	{
		return;
	}
	if (obj.type === STRUCTURE && obj.player !== me)
	{
		const key = obj.x + "_" + obj.y;
		delete aoaEnemyStructureMemory[key];
	}
}

function eventDroidIdle(droid)
{
	if (!droid || droid.player !== me)
	{
		return;
	}
	if (droid.droidType === DROID_CONSTRUCT)
	{
		aoaAssignIdleTruckWork(droid);
	}
	else if (droid.group === grpScouts)
	{
		aoaDispatchScout(droid);
	}
}
