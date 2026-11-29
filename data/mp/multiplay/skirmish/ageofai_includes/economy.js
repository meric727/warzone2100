// Economy, Base Infrastructure, Short-Queue Adaptive Production & Paid Research
// Inspired by Empire-Earth-Age-of-AI dll/ai/econ.c, build.c, produce.c, research.c

const _AOA_CORE_RESEARCH = [
	"R-Wpn-MG-Damage01",
	"R-Sys-Engineering01",
	"R-Defense-Tower01",
	"R-Wpn-MG2Mk1",
	"R-Struc-PowerModuleMk1",
	"R-Struc-Research-Module",
	"R-Struc-Research-Upgrade01",
	"R-Vehicle-Prop-Halftracks",
	"R-Wpn-Cannon1Mk1",
	"R-Defense-Pillbox01",
	"R-Defense-Pillbox04",
	"R-Defense-HardcreteWall",
	"R-Defense-HardcreteGate",
	"R-Vehicle-Body05",
	"R-Wpn-MG3Mk1",
	"R-Wpn-Rocket05-MiniPod",
	"R-Defense-Tower06",
	"R-Struc-Factory-Module",
	"R-Struc-RepairFacility",
	"R-Sys-MobileRepairTurret01",
	"R-Wpn-Cannon2Mk1",
	"R-Wpn-Rocket01-LtAT",
	"R-Defense-WallTower02",
	"R-Defense-WallTower06",
	"R-Vehicle-Metals02",
	"R-Cyborg-Metals02",
	"R-Struc-Power-Upgrade01c",
	"R-Struc-Research-Upgrade04",
	"R-Vehicle-Prop-Hover",
	"R-Vehicle-Prop-Tracks",
	"R-Wpn-Mortar01Lt",
	"R-Wpn-Mortar02Hvy",
	"R-Wpn-Cannon4AMk1",
	"R-Defense-WallTower-HPVcannon",
	"R-Sys-Autorepair-General",
	"R-Vehicle-Body11",
	"R-Wpn-MG4",
	"R-Defense-Wall-RotMg",
	"R-Struc-VTOLFactory",
	"R-Struc-VTOLPad",
	"R-Wpn-Rocket07-Tank-Killer",
	"R-Defense-WallTower-HvyA-Trocket",
	"R-Wpn-AAGun01",
	"R-Defense-AASite-QuadBof",
	"R-Vehicle-Body06",
	"R-Vehicle-Body09",
	"R-Wpn-Cannon5",
	"R-Wpn-RailGun01",
	"R-Wpn-HowitzerMk1",
	"R-Wpn-Bomb02",
	"R-Struc-Research-Upgrade09",
	"R-Struc-Power-Upgrade03a",
	"R-Struc-Factory-Upgrade09",
	"R-Vehicle-Metals06",
	"R-Vehicle-Armor-Heat06",
	"R-Wpn-Missile2A-T",
	"R-Defense-WallTower-A-Tmiss",
	"R-Wpn-RailGun02",
	"R-Wpn-RailGun03",
	"R-Defense-WallTower-Rail3",
	"R-Vehicle-Body10",
	"R-Vehicle-Body14",
	"R-Sys-Sensor-UpLink"
];

function aoaTryBuildInBase(truck, structStat)
{
	if (!truck || !isStructureAvailable(structStat, me))
	{
		return false;
	}
	const loc = pickStructLocation(truck, structStat, aoaBase.x, aoaBase.y, 1);
	if (loc && safeDest(me, loc.x, loc.y) && droidCanReach(truck, loc.x, loc.y))
	{
		orderDroidBuild(truck, DORDER_BUILD, structStat, loc.x, loc.y);
		return true;
	}
	return false;
}

function aoaTryUpgradeModule(truck, baseStructType, modStat, maxModules)
{
	if (!truck || !isStructureAvailable(modStat, me))
	{
		return false;
	}
	const list = enumStruct(me, baseStructType);
	for (let i = 0; i < list.length; ++i)
	{
		const s = list[i];
		if (s.status === BUILT && s.modules < maxModules && safeDest(me, s.x, s.y))
		{
			orderDroidBuild(truck, DORDER_BUILD, modStat, s.x, s.y);
			return true;
		}
	}
	return false;
}

function aoaHelpUnfinishedOrDamagedStruct(truck)
{
	const structs = enumStruct(me);
	for (let i = 0; i < structs.length; ++i)
	{
		const s = structs[i];
		if (!safeDest(me, s.x, s.y))
		{
			continue;
		}
		if (s.status !== BUILT && distBetweenTwoPoints(truck.x, truck.y, s.x, s.y) <= 22)
		{
			orderDroidObj(truck, DORDER_HELPBUILD, s);
			return true;
		}
		if (s.status === BUILT && s.health < 75 && distBetweenTwoPoints(truck.x, truck.y, s.x, s.y) <= 18)
		{
			orderDroidObj(truck, DORDER_REPAIR, s);
			return true;
		}
	}
	return false;
}

function aoaAssignIdleTruckWork(truck)
{
	if (!truck || truck.droidType !== DROID_CONSTRUCT)
	{
		return;
	}
	if (truck.order === DORDER_BUILD || truck.order === DORDER_HELPBUILD || truck.order === DORDER_REPAIR)
	{
		return;
	}
	if (aoaHelpUnfinishedOrDamagedStruct(truck))
	{
		return;
	}

	const factories = enumStruct(me, FACTORY).length;
	const labs = enumStruct(me, RESEARCH_LAB).length;
	const gens = enumStruct(me, POWER_GEN).length;
	const hqs = enumStruct(me, HQ).length;
	const derricks = enumStruct(me, RESOURCE_EXTRACTOR).length;
	const cybFacs = enumStruct(me, CYBORG_FACTORY).length;
	const repairFacs = enumStruct(me, REPAIR_FACILITY).length;
	const fuelDepots = enumStruct(me, FUEL_DEPOT).length;
	const vtolFacs = enumStruct(me, VTOL_FACTORY).length;
	const vtolPads = enumStruct(me, REARM_PAD).length;
	const power = playerPower(me);

	// Send low-fuel construction trucks to refuel at an existing Fuel Depot before long trips
	if (truck.fuel !== null && truck.fuel < 25 && fuelDepots > 0)
	{
		const depots = enumStruct(me, FUEL_DEPOT);
		for (let i = 0; i < depots.length; ++i)
		{
			if (depots[i].status === BUILT && safeDest(me, depots[i].x, depots[i].y))
			{
				if (distBetweenTwoPoints(truck.x, truck.y, depots[i].x, depots[i].y) > 2)
				{
					const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
					for (let d = 0; d < dirs.length; ++d)
					{
						const nx = depots[i].x + dirs[d][0];
						const ny = depots[i].y + dirs[d][1];
						if (droidCanReach(truck, nx, ny))
						{
							orderDroidLoc(truck, DORDER_MOVE, nx, ny);
							break;
						}
					}
				}
				return;
			}
		}
	}

	// Core base build order (never blocks on an unplaceable building — "Working build queue")
	if (factories === 0 && aoaTryBuildInBase(truck, _AOA_STRUCTS.factory))
	{
		return;
	}
	if (gens === 0 && aoaTryBuildInBase(truck, _AOA_STRUCTS.gen))
	{
		return;
	}
	if (labs === 0 && aoaTryBuildInBase(truck, _AOA_STRUCTS.lab))
	{
		return;
	}
	if (hqs === 0 && aoaTryBuildInBase(truck, _AOA_STRUCTS.hq))
	{
		return;
	}
	if (fuelDepots === 0 && power > 120 && aoaTryBuildInBase(truck, _AOA_STRUCTS.fuelDepot))
	{
		return;
	}

	// Ensure sufficient Power Generators (1 per 4 derricks)
	const neededGens = Math.max(1, Math.ceil(derricks / 4));
	if (gens < neededGens && aoaTryBuildInBase(truck, _AOA_STRUCTS.gen))
	{
		return;
	}

	// Capture nearby safe oil if available
	if (derricks < 4 && aoaClaimFreeOilForTruck(truck))
	{
		return;
	}

	// Upgrade Power & Research & Factory modules
	if (aoaTryUpgradeModule(truck, POWER_GEN, _AOA_STRUCTS.powMod, 1))
	{
		return;
	}
	if (factories < 2 && power > 200 && aoaTryBuildInBase(truck, _AOA_STRUCTS.factory))
	{
		return;
	}
	if (labs < 2 && power > 220 && aoaTryBuildInBase(truck, _AOA_STRUCTS.lab))
	{
		return;
	}
	if (cybFacs < 1 && power > 220 && aoaTryBuildInBase(truck, _AOA_STRUCTS.cyborgFactory))
	{
		return;
	}
	if (repairFacs < 1 && power > 200 && aoaTryBuildInBase(truck, _AOA_STRUCTS.repair))
	{
		return;
	}
	if (fuelDepots < Math.min(4, factories) && power > 260 && aoaTryBuildInBase(truck, _AOA_STRUCTS.fuelDepot))
	{
		return;
	}
	if (power > 260 && aoaTryUpgradeModule(truck, RESEARCH_LAB, _AOA_STRUCTS.resMod, 1))
	{
		return;
	}
	if (power > 280 && aoaTryUpgradeModule(truck, FACTORY, _AOA_STRUCTS.facMod, 2))
	{
		return;
	}

	// Scale production where it's needed ("Production where it's needed" from Age of AI)
	if (power > 550 && factories < 4 && aoaTryBuildInBase(truck, _AOA_STRUCTS.factory))
	{
		return;
	}
	if (power > 550 && labs < 4 && aoaTryBuildInBase(truck, _AOA_STRUCTS.lab))
	{
		return;
	}
	if (power > 500 && cybFacs < 3 && aoaTryBuildInBase(truck, _AOA_STRUCTS.cyborgFactory))
	{
		return;
	}
	if (power > 600 && vtolFacs < 1 && aoaTryBuildInBase(truck, _AOA_STRUCTS.vtolFactory))
	{
		return;
	}
	if (vtolFacs > 0 && vtolPads < Math.max(2, Math.ceil(groupSize(grpVtols) / 2)) && aoaTryBuildInBase(truck, _AOA_STRUCTS.vtolPad))
	{
		return;
	}
	if (power > 900 && repairFacs < 2 && aoaTryBuildInBase(truck, _AOA_STRUCTS.repair))
	{
		return;
	}
	if (power > 1200 && enumStruct(me, SAT_UPLINK).length === 0 && aoaTryBuildInBase(truck, _AOA_STRUCTS.uplink))
	{
		return;
	}

	// Otherwise expand oils or build Dinic min-cut / border choke defenses
	if (!aoaClaimFreeOilForTruck(truck))
	{
		aoaBuildChokeAndRingDefenses(truck);
	}
}

function aoaRunEconomyTick()
{
	const baseTrucks = enumGroup(grpBaseTrucks);
	const expandTrucks = enumGroup(grpExpandTrucks);

	// Rebalance trucks if base lost a constructor
	if (baseTrucks.length < 2 && expandTrucks.length > 1)
	{
		groupAdd(grpBaseTrucks, expandTrucks[0]);
	}

	const updatedBaseTrucks = enumGroup(grpBaseTrucks);
	for (let i = 0; i < updatedBaseTrucks.length; ++i)
	{
		aoaAssignIdleTruckWork(updatedBaseTrucks[i]);
	}
}

function aoaChooseTankWeaponList()
{
	// Adapt weapon mix strictly from honestly scouted enemy composition
	if (aoaEnemyVtolCount >= 3 && syncRandom(100) < 25)
	{
		return _AOA_WEAPONS_AA;
	}
	if (aoaTerritoryPlan && aoaTerritoryPlan.enemyDefenses && aoaTerritoryPlan.enemyDefenses.length >= 4 && groupSize(grpSiege) < 5 && syncRandom(100) < 30)
	{
		return _AOA_WEAPONS_SIEGE;
	}
	if (aoaEnemyCyborgCount > aoaEnemyTankCount + 3 && syncRandom(100) < 55)
	{
		return _AOA_WEAPONS_AP;
	}
	if (syncRandom(100) < 25)
	{
		return _AOA_WEAPONS_AP;
	}
	return _AOA_WEAPONS_AT;
}

function aoaBuildCyborgInFactory(fac)
{
	const totalTrucks = groupSize(grpBaseTrucks) + groupSize(grpExpandTrucks);
	if (totalTrucks < 6 && componentAvailable("Construct", "CyborgSpade"))
	{
		if (buildDroid(fac, "Combat Engineer", "CyborgLightBody", "CyborgLegs", null, null, "CyborgSpade"))
		{
			return true;
		}
	}

	const cyborgTemplates = [
		{ body: "CyborgHeavyBody", weap: "Cyb-Hvywpn-A-T" },
		{ body: "CyborgHeavyBody", weap: "Cyb-Hvywpn-RailGunner" },
		{ body: "CyborgHeavyBody", weap: "Cyb-Hvywpn-TK" },
		{ body: "CyborgHeavyBody", weap: "Cyb-Hvywpn-HPV" },
		{ body: "CyborgHeavyBody", weap: "Cyb-Hvywpn-Acannon" },
		{ body: "CyborgHeavyBody", weap: "Cyb-Hvywpn-Mcannon" },
		{ body: "CyborgLightBody", weap: "Cyb-Wpn-Atmiss" },
		{ body: "CyborgLightBody", weap: "Cyb-Wpn-Rail1" },
		{ body: "CyborgLightBody", weap: "CyborgRotMG" },
		{ body: "CyborgLightBody", weap: "CyborgRocket" },
		{ body: "CyborgLightBody", weap: "CyborgCannon" },
		{ body: "CyborgLightBody", weap: "Cyb-Wpn-Thermite" },
		{ body: "CyborgLightBody", weap: "CyborgFlamer01" },
		{ body: "CyborgLightBody", weap: "CyborgChaingun" }
	];

	const preferAP = aoaEnemyCyborgCount > aoaEnemyTankCount + 2;
	for (let i = 0; i < cyborgTemplates.length; ++i)
	{
		const tpl = cyborgTemplates[i];
		if (preferAP && i < 6 && syncRandom(100) < 50)
		{
			continue;
		}
		if (buildDroid(fac, "AoA Cyborg", tpl.body, "CyborgLegs", null, null, tpl.weap))
		{
			return true;
		}
	}
	return false;
}

function aoaRunProductionTick()
{
	const power = playerPower(me);
	const totalTrucks = groupSize(grpBaseTrucks) + groupSize(grpExpandTrucks);
	const targetTrucks = Math.min(10, Math.max(5, enumStruct(me, RESOURCE_EXTRACTOR).length > 8 ? 8 : 6));

	// Short queues & Economy Emergency: if economy collapsed, prioritize trucks before soldiers!
	const factories = enumStruct(me, FACTORY);
	for (let i = 0; i < factories.length; ++i)
	{
		const fac = factories[i];
		if (fac.status !== BUILT || !structureIdle(fac))
		{
			continue;
		}
		if (totalTrucks < targetTrucks && (power > 50 || totalTrucks < 2))
		{
			if (buildDroid(fac, "AoA Constructor", _AOA_BODIES_FAST, _AOA_PROP_FAST, null, null, "Spade1Mk1"))
			{
				return; // Build 1 truck at a time so we don't over-queue trucks
			}
		}
		if (aoaEconomyEmergency && !aoaMusterActive)
		{
			continue; // Conserve power to rebuild trucks & derricks unless base is under direct attack
		}
		if (power < 90 && groupSize(grpMainArmy) > 4)
		{
			continue;
		}
		if (groupSize(grpScouts) < 1 && gameTime > 45000)
		{
			if (buildDroid(fac, "AoA Recon", _AOA_BODIES_FAST, _AOA_PROP_FAST, null, null, _AOA_WEAPONS_AP))
			{
				continue;
			}
		}
		const weapons = aoaChooseTankWeaponList();
		const useFast = (weapons === _AOA_WEAPONS_SIEGE || syncRandom(100) < 30);
		const bodies = useFast ? _AOA_BODIES_FAST : _AOA_BODIES_TANK;
		const props = useFast ? _AOA_PROP_FAST : _AOA_PROP_COMBAT;
		if (!buildDroid(fac, "AoA Combat", bodies, props, null, null, weapons))
		{
			// Fallback: train strongest affordable unit ("Unit choice" from Age of AI)
			buildDroid(fac, "AoA Fallback", "Body1REC", "wheeled01", null, null, _AOA_WEAPONS_AT);
		}
	}

	if (!aoaEconomyEmergency && power > 80)
	{
		const cybFacs = enumStruct(me, CYBORG_FACTORY);
		for (let i = 0; i < cybFacs.length; ++i)
		{
			const cfac = cybFacs[i];
			if (cfac.status === BUILT && structureIdle(cfac))
			{
				aoaBuildCyborgInFactory(cfac);
			}
		}
	}

	if (!aoaEconomyEmergency && power > 220 && groupSize(grpVtols) < 14)
	{
		const vtolFacs = enumStruct(me, VTOL_FACTORY);
		for (let i = 0; i < vtolFacs.length; ++i)
		{
			const vfac = vtolFacs[i];
			if (vfac.status === BUILT && structureIdle(vfac))
			{
				buildDroid(vfac, "AoA Strike VTOL", _AOA_BODIES_FAST, "V-Tol", null, null, _AOA_WEAPONS_VTOL);
			}
		}
	}
}

function aoaRunResearchTick()
{
	if (aoaEconomyEmergency && playerPower(me) < 120)
	{
		return;
	}
	const labs = enumStruct(me, RESEARCH_LAB);
	for (let i = 0; i < labs.length; ++i)
	{
		const lab = labs[i];
		if (lab.status !== BUILT || !structureIdle(lab))
		{
			continue;
		}
		if (pursueResearch(lab, _AOA_CORE_RESEARCH))
		{
			continue;
		}
		const avail = enumResearch();
		if (avail.length > 0)
		{
			const pick = avail[syncRandom(avail.length)];
			pursueResearch(lab, pick.name);
		}
	}
}
