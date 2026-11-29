// Muster, Wave Cohesion Tether, Threat-Aware Flank Routing & Counter-Siege Sorties
// Inspired by Empire-Earth-Age-of-AI dll/ai/mass.c, defence.c, attack.c, and counterfire.c

function aoaComputeSquadCentroid(units)
{
	if (!units || units.length === 0)
	{
		return { x: aoaBase.x, y: aoaBase.y };
	}
	let sx = 0;
	let sy = 0;
	for (let i = 0; i < units.length; ++i)
	{
		sx += units[i].x;
		sy += units[i].y;
	}
	return {
		x: Math.round(sx / units.length),
		y: Math.round(sy / units.length)
	};
}

function aoaRetreatDamagedDroid(droid)
{
	if (!droid)
	{
		return;
	}
	const repairs = enumStruct(me, REPAIR_FACILITY);
	for (let i = 0; i < repairs.length; ++i)
	{
		if (repairs[i].status === BUILT && safeDest(me, repairs[i].x, repairs[i].y))
		{
			orderDroidObj(droid, DORDER_REPAIR, repairs[i]);
			return;
		}
	}
	const safePt = aoaMusterPoint || aoaBase;
	orderDroidLoc(droid, DORDER_MOVE, safePt.x, safePt.y);
}

function aoaNeedsRefuelNow(droid)
{
	if (!droid || droid.fuel === null)
	{
		return false;
	}
	if (droid.fuel < 25)
	{
		return true;
	}
	// If already parked right next to a built Fuel Depot, finish topping up to >= 85% before leaving!
	if (droid.fuel < 85)
	{
		const depots = enumStruct(me, FUEL_DEPOT);
		for (let i = 0; i < depots.length; ++i)
		{
			if (depots[i].status === BUILT && distBetweenTwoPoints(droid.x, droid.y, depots[i].x, depots[i].y) <= 3)
			{
				return true;
			}
		}
	}
	return false;
}

function aoaRetreatLowFuelDroid(droid)
{
	if (!droid)
	{
		return false;
	}
	const depots = enumStruct(me, FUEL_DEPOT);
	let bestDepot = null;
	let bestDist = 999999;
	for (let i = 0; i < depots.length; ++i)
	{
		const d = depots[i];
		if (d.status === BUILT && safeDest(me, d.x, d.y))
		{
			const dist = distBetweenTwoPoints(droid.x, droid.y, d.x, d.y);
			if (dist < bestDist)
			{
				bestDist = dist;
				bestDepot = d;
			}
		}
	}
	if (!bestDepot)
	{
		return false;
	}
	if (bestDist > 2)
	{
		const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
		for (let d = 0; d < dirs.length; ++d)
		{
			const nx = bestDepot.x + dirs[d][0];
			const ny = bestDepot.y + dirs[d][1];
			if (droidCanReach(droid, nx, ny))
			{
				orderDroidLoc(droid, DORDER_MOVE, nx, ny);
				break;
			}
		}
	}
	return true;
}

// Counter-Siege (port of Empire-Earth-Age-of-AI dll/ai/counterfire.c):
// Clusters visible enemy indirect-fire shooters shelling us from range, checks visible escort strength,
// and commits a fast strike group (or VTOL airstrike) when local force >= 1.35x escort!
function aoaTriggerImmediateCounterSiege(victim, shooter)
{
	if (!shooter || shooter.type !== DROID || !shooter.hasIndirect)
	{
		return;
	}
	aoaCounterSiegeTargetId = shooter.id;
	aoaRunCounterSiegeTick();
}

function aoaRunCounterSiegeTick()
{
	// Release previous Counter-Siege units once hold expires or target is eliminated
	const committed = enumGroup(grpCounterSiege);
	if (committed.length > 0 && gameTime >= aoaCounterSiegeUntil)
	{
		for (let i = 0; i < committed.length; ++i)
		{
			groupAdd(grpMainArmy, committed[i]);
		}
		aoaCounterSiegeTargetId = -1;
	}

	// Scan honestly visible enemy units for long-range indirect-fire shooters (mortars, howitzers, ripple rockets)
	const shooters = [];
	for (let p = 0; p < maxPlayers; ++p)
	{
		if (p === me || allianceExistsBetween(me, p))
		{
			continue;
		}
		const seenEnemies = enumDroid(p, DROID_ANY, me);
		for (let i = 0; i < seenEnemies.length; ++i)
		{
			const e = seenEnemies[i];
			if (!e.hasIndirect || isVTOL(e))
			{
				continue;
			}
			// Check if within threatening distance of any of our structures or army
			const nearFriendly = enumRange(e.x, e.y, 26, me, true);
			if (nearFriendly.length > 0)
			{
				shooters.push(e);
			}
		}
	}

	if (shooters.length === 0)
	{
		return;
	}

	// Pick primary shooter cluster (preferring recent attacker)
	let primaryShooter = shooters[0];
	for (let i = 0; i < shooters.length; ++i)
	{
		if (shooters[i].id === aoaCounterSiegeTargetId)
		{
			primaryShooter = shooters[i];
			break;
		}
	}

	const cluster = [];
	for (let i = 0; i < shooters.length; ++i)
	{
		if (distBetweenTwoPoints(shooters[i].x, shooters[i].y, primaryShooter.x, primaryShooter.y) <= 6)
		{
			cluster.push(shooters[i]);
		}
	}

	// Count visible enemy escort within CF_ESCORT = 10 tiles (honest seen=true)
	const escortObjs = enumRange(primaryShooter.x, primaryShooter.y, 10, ENEMIES, true);
	let escortPower = 0;
	for (let i = 0; i < escortObjs.length; ++i)
	{
		const obj = escortObjs[i];
		if (obj.type === DROID)
		{
			escortPower += aoaEstimateDroidPower(obj);
		}
		else if (obj.type === STRUCTURE && obj.stattype === DEFENSE)
		{
			escortPower += aoaEstimateStructureDefensePower(obj);
		}
	}

	// First request VTOL strike if armed VTOLs are ready (just like counterfire.c af_request!)
	const vtols = enumGroup(grpVtols);
	let sentVtols = 0;
	for (let i = 0; i < vtols.length && sentVtols < 4; ++i)
	{
		const v = vtols[i];
		if (v.armed >= 50 && v.health >= 60 && (v.fuel === null || v.fuel >= 30))
		{
			orderDroidObj(v, DORDER_ATTACK, cluster[sentVtols % cluster.length]);
			sentVtols += 1;
		}
	}

	// Gather nearby mobile land strikers within CF_FROM = 26 tiles
	const candidates = [];
	const army = enumGroup(grpMainArmy);
	for (let i = 0; i < army.length; ++i)
	{
		const u = army[i];
		if (u.health >= 55 && (u.fuel === null || u.fuel >= 20) && distBetweenTwoPoints(u.x, u.y, primaryShooter.x, primaryShooter.y) <= 26 && droidCanReach(u, primaryShooter.x, primaryShooter.y))
		{
			candidates.push(u);
		}
	}
	const existingCS = enumGroup(grpCounterSiege);
	for (let i = 0; i < existingCS.length; ++i)
	{
		if (existingCS[i].health >= 50)
		{
			candidates.push(existingCS[i]);
		}
	}

	candidates.sort((a, b) =>
		distBetweenTwoPoints(a.x, a.y, primaryShooter.x, primaryShooter.y) -
		distBetweenTwoPoints(b.x, b.y, primaryShooter.x, primaryShooter.y)
	);

	let strikePower = 0;
	const chosen = [];
	const requiredPower = Math.max(120, Math.round(escortPower * 1.35));
	for (let i = 0; i < candidates.length && chosen.length < 14; ++i)
	{
		chosen.push(candidates[i]);
		strikePower += aoaEstimateDroidPower(candidates[i]);
		if (strikePower >= requiredPower && chosen.length >= cluster.length)
		{
			break;
		}
	}

	// Only launch land Counter-Siege if our strike force wins by CF_WIN (1.35x) — no suicide trickle!
	if (strikePower >= requiredPower)
	{
		aoaCounterSiegeUntil = gameTime + 35000;
		for (let i = 0; i < chosen.length; ++i)
		{
			groupAdd(grpCounterSiege, chosen[i]);
			const targetShooter = cluster[i % cluster.length];
			orderDroidObj(chosen[i], DORDER_ATTACK, targetShooter);
		}
	}
}

function aoaRespondToBaseAttack(victim, attacker)
{
	// Measure enemy attack force inside/near our base vs our local defense + army power (Muster check!)
	const intrudingEnemies = enumRange(aoaBase.x, aoaBase.y, 24, ENEMIES, true);
	let enemyIntruderPower = 0;
	for (let i = 0; i < intrudingEnemies.length; ++i)
	{
		if (intrudingEnemies[i].type === DROID)
		{
			enemyIntruderPower += aoaEstimateDroidPower(intrudingEnemies[i]);
		}
	}

	const localFriendly = enumRange(aoaBase.x, aoaBase.y, 24, me, true);
	let localDefensePower = 0;
	for (let i = 0; i < localFriendly.length; ++i)
	{
		const obj = localFriendly[i];
		if (obj.type === DROID)
		{
			localDefensePower += aoaEstimateDroidPower(obj);
		}
		else if (obj.type === STRUCTURE && obj.stattype === DEFENSE)
		{
			localDefensePower += aoaEstimateStructureDefensePower(obj);
		}
	}

	// MUSTER (port of Empire-Earth-Age-of-AI defence.c "Muster"):
	// If enemy army in our base is overwhelming (>= 1.8x our local army + towers), stop feeding units one by one!
	// Gather them at musterPoint until combined army + reinforcement strength can win, and pull nearby trucks to safety!
	if (enemyIntruderPower > 350 && enemyIntruderPower >= localDefensePower * 1.8)
	{
		aoaMusterActive = true;
		const musterPt = aoaMusterPoint || aoaBase;
		const allTrucks = enumGroup(grpExpandTrucks);
		for (let i = 0; i < allTrucks.length; ++i)
		{
			if (distBetweenTwoPoints(allTrucks[i].x, allTrucks[i].y, attacker.x, attacker.y) <= 10)
			{
				orderDroidLoc(allTrucks[i], DORDER_MOVE, musterPt.x, musterPt.y);
			}
		}
		return;
	}

	// Otherwise our defense + army can crush the intruder — strike together!
	aoaMusterActive = false;
	const defenders = enumGroup(grpMainArmy);
	for (let i = 0; i < defenders.length; ++i)
	{
		if (defenders[i].health >= 50 && distBetweenTwoPoints(defenders[i].x, defenders[i].y, victim.x, victim.y) <= 32)
		{
			orderDroidLoc(defenders[i], DORDER_SCOUT, attacker.x, attacker.y);
		}
	}
}

function aoaReleaseReinforcementsIfReady(armyCentroid)
{
	const held = enumGroup(grpReinforceHold);
	if (held.length === 0)
	{
		return;
	}

	// Release held reinforcements in cohesive waves of >= 4 (never single-unit trickle, like mass.c GATHER!)
	if (!aoaMusterActive && (held.length >= 4 || !aoaWaveLaunching))
	{
		for (let i = 0; i < held.length; ++i)
		{
			groupAdd(grpMainArmy, held[i]);
			if (aoaWaveLaunching && armyCentroid)
			{
				orderDroidLoc(held[i], DORDER_MOVE, armyCentroid.x, armyCentroid.y);
			}
		}
	}
	else
	{
		const holdPt = aoaMusterPoint || aoaBase;
		for (let i = 0; i < held.length; ++i)
		{
			if (distBetweenTwoPoints(held[i].x, held[i].y, holdPt.x, holdPt.y) > 6)
			{
				orderDroidLoc(held[i], DORDER_MOVE, holdPt.x, holdPt.y);
			}
		}
	}
}

function aoaRunArmyTacticsTick()
{
	// Check if Muster state can now break out in a unified counter-attack!
	if (aoaMusterActive)
	{
		const intruding = enumRange(aoaBase.x, aoaBase.y, 24, ENEMIES, true);
		let enemyNearBasePower = 0;
		let targetIntruder = null;
		for (let i = 0; i < intruding.length; ++i)
		{
			if (intruding[i].type === DROID)
			{
				enemyNearBasePower += aoaEstimateDroidPower(intruding[i]);
				if (!targetIntruder)
				{
					targetIntruder = intruding[i];
				}
			}
		}

		// Merge held reinforcements with main army at muster point to measure combined breakout power
		const mainUnits = enumGroup(grpMainArmy);
		const heldUnits = enumGroup(grpReinforceHold);
		let combinedPower = 0;
		for (let i = 0; i < mainUnits.length; ++i)
		{
			combinedPower += aoaEstimateDroidPower(mainUnits[i]);
		}
		for (let i = 0; i < heldUnits.length; ++i)
		{
			combinedPower += aoaEstimateDroidPower(heldUnits[i]);
		}

		if (enemyNearBasePower === 0 || combinedPower >= enemyNearBasePower * 0.95 || (mainUnits.length + heldUnits.length) >= 16)
		{
			// Breakout! Strike together as one mass!
			aoaMusterActive = false;
			for (let i = 0; i < heldUnits.length; ++i)
			{
				groupAdd(grpMainArmy, heldUnits[i]);
			}
			if (targetIntruder)
			{
				const fullArmy = enumGroup(grpMainArmy);
				for (let i = 0; i < fullArmy.length; ++i)
				{
					if (fullArmy[i].health >= 45)
					{
						orderDroidLoc(fullArmy[i], DORDER_SCOUT, targetIntruder.x, targetIntruder.y);
					}
				}
				return;
			}
		}
		else
		{
			// Keep rallying safely at Muster point while factories pump reinforcements
			const musterPt = aoaMusterPoint || aoaBase;
			for (let i = 0; i < mainUnits.length; ++i)
			{
				if (distBetweenTwoPoints(mainUnits[i].x, mainUnits[i].y, musterPt.x, musterPt.y) > 7)
				{
					orderDroidLoc(mainUnits[i], DORDER_MOVE, musterPt.x, musterPt.y);
				}
			}
			return;
		}
	}

	const army = enumGroup(grpMainArmy);
	const siege = enumGroup(grpSiege);
	const healthyArmy = [];
	let ourArmyPower = 0;

	for (let i = 0; i < army.length; ++i)
	{
		const u = army[i];
		if (u.health < 45)
		{
			aoaRetreatDamagedDroid(u);
			continue;
		}
		if (aoaNeedsRefuelNow(u) && aoaRetreatLowFuelDroid(u))
		{
			continue;
		}
		healthyArmy.push(u);
		ourArmyPower += aoaEstimateDroidPower(u);
	}
	for (let i = 0; i < siege.length; ++i)
	{
		if (siege[i].health < 50)
		{
			aoaRetreatDamagedDroid(siege[i]);
		}
		else if (aoaNeedsRefuelNow(siege[i]) && aoaRetreatLowFuelDroid(siege[i]))
		{
			continue;
		}
		else
		{
			ourArmyPower += aoaEstimateDroidPower(siege[i]);
		}
	}

	const centroid = aoaComputeSquadCentroid(healthyArmy);
	aoaReleaseReinforcementsIfReady(centroid);

	// Wave Launch Gate (mass.c WAIT):
	// Gather at home guard / forward choke until our mass >= 1.25x known enemy army power (or min wave size)
	const minWaveSize = (difficulty === EASY) ? 10 : ((difficulty === MEDIUM) ? 8 : 7);
	const requiredAttackPower = Math.max(700, Math.round(aoaKnownEnemyPower * 1.25));

	// Pull back if our attacking wave was whittled down below 55% of known enemy force ("pulls back when it isn't winning")
	if (aoaWaveLaunching && (healthyArmy.length < 4 || (aoaKnownEnemyPower > 800 && ourArmyPower < aoaKnownEnemyPower * 0.55)))
	{
		aoaWaveLaunching = false;
		aoaCurrentRoute = [];
		aoaCurrentRouteIdx = 0;
	}

	if (!aoaWaveLaunching)
	{
		if (aoaWaveWaitStartedAt === 0)
		{
			aoaWaveWaitStartedAt = gameTime;
		}
		const waitedLongEnough = (gameTime - aoaWaveWaitStartedAt) > 240000 && healthyArmy.length >= minWaveSize + 4;
		if (healthyArmy.length >= minWaveSize && (ourArmyPower >= requiredAttackPower || waitedLongEnough || healthyArmy.length >= 22))
		{
			aoaWaveLaunching = true;
			aoaWaveWaitStartedAt = 0;
			aoaCurrentTarget = aoaChooseBestAssaultTarget();
			if (aoaCurrentTarget)
			{
				const prop = aoaPrimaryGroundPropulsion();
				// If we bring strong siege (>= 3 artillery), lower tower avoidance slightly so siege cracks towers;
				// otherwise route AROUND known enemy tower lines (attack.c)!
				const threatWeight = (siege.length >= 3) ? 120 : 360;
				aoaCurrentRoute = aiFindThreatRoute(prop, centroid.x, centroid.y, aoaCurrentTarget.x, aoaCurrentTarget.y, threatWeight);
				aoaCurrentRouteIdx = 0;
			}
		}
		else
		{
			// Home Guard: station massed army at our primary border choke or base perimeter!
			let guardPt = aoaMusterPoint || aoaBase;
			if (aoaTerritoryPlan && aoaTerritoryPlan.frontChokes && aoaTerritoryPlan.frontChokes.length > 0)
			{
				const front = aoaTerritoryPlan.frontChokes[0];
				if (safeDest(me, front.x, front.y))
				{
					guardPt = front;
				}
			}
			for (let i = 0; i < healthyArmy.length; ++i)
			{
				if (distBetweenTwoPoints(healthyArmy[i].x, healthyArmy[i].y, guardPt.x, guardPt.y) > 8)
				{
					orderDroidLoc(healthyArmy[i], DORDER_SCOUT, guardPt.x, guardPt.y);
				}
			}
			for (let i = 0; i < siege.length; ++i)
			{
				if (siege[i].health >= 50 && !aoaNeedsRefuelNow(siege[i]) && distBetweenTwoPoints(siege[i].x, siege[i].y, guardPt.x, guardPt.y) > 10)
				{
					orderDroidLoc(siege[i], DORDER_MOVE, guardPt.x, guardPt.y);
				}
			}
			return;
		}
	}

	// Active Wave Advance with Threat-Aware Waypoints & Cohesion Tether (mass.c TETHER + REGROUP)
	if (!aoaCurrentTarget || distBetweenTwoPoints(centroid.x, centroid.y, aoaCurrentTarget.x, aoaCurrentTarget.y) <= 6)
	{
		aoaCurrentTarget = aoaChooseBestAssaultTarget();
		if (aoaCurrentTarget)
		{
			const prop = aoaPrimaryGroundPropulsion();
			aoaCurrentRoute = aiFindThreatRoute(prop, centroid.x, centroid.y, aoaCurrentTarget.x, aoaCurrentTarget.y, 340);
			aoaCurrentRouteIdx = 0;
		}
	}

	let stepGoal = aoaCurrentTarget;
	if (aoaCurrentRoute && aoaCurrentRoute.length > 0)
	{
		while (aoaCurrentRouteIdx + 1 < aoaCurrentRoute.length &&
			distBetweenTwoPoints(centroid.x, centroid.y, aoaCurrentRoute[aoaCurrentRouteIdx].x, aoaCurrentRoute[aoaCurrentRouteIdx].y) <= 8)
		{
			aoaCurrentRouteIdx += 1;
		}
		stepGoal = aoaCurrentRoute[aoaCurrentRouteIdx];
	}

	if (!stepGoal)
	{
		return;
	}

	// Check if there are visible enemies near the squad centroid right now (fight together!)
	const visibleNearSquad = enumRange(centroid.x, centroid.y, 14, ENEMIES, true);
	let immediateEnemy = null;
	for (let i = 0; i < visibleNearSquad.length; ++i)
	{
		if (visibleNearSquad[i].type === DROID || visibleNearSquad[i].type === STRUCTURE)
		{
			immediateEnemy = visibleNearSquad[i];
			break;
		}
	}

	const isFinalWaypoint = (!aoaCurrentRoute || aoaCurrentRouteIdx >= aoaCurrentRoute.length - 1);

	for (let i = 0; i < healthyArmy.length; ++i)
	{
		const u = healthyArmy[i];
		const distFromCentroid = distBetweenTwoPoints(u.x, u.y, centroid.x, centroid.y);

		// Cohesion Tether / Regroup: stragglers > 14 tiles from squad centroid regroup before pushing!
		if (distFromCentroid > 14 && healthyArmy.length >= 4)
		{
			orderDroidLoc(u, DORDER_MOVE, centroid.x, centroid.y);
			continue;
		}

		if (immediateEnemy)
		{
			orderDroidLoc(u, DORDER_SCOUT, immediateEnemy.x, immediateEnemy.y);
		}
		else if (!isFinalWaypoint)
		{
			// Intermediate threat-avoiding flank waypoint: use DORDER_MOVE so A* respects threat avoidance!
			orderDroidLoc(u, DORDER_MOVE, stepGoal.x, stepGoal.y);
		}
		else
		{
			orderDroidLoc(u, DORDER_SCOUT, stepGoal.x, stepGoal.y);
		}
	}

	// Siege units trail 4-6 tiles behind the main army and bombard scouted enemy defenses from range!
	for (let i = 0; i < siege.length; ++i)
	{
		const s = siege[i];
		if (s.health < 50 || aoaNeedsRefuelNow(s))
		{
			continue;
		}
		if (immediateEnemy && immediateEnemy.type === STRUCTURE)
		{
			orderDroidObj(s, DORDER_ATTACK, immediateEnemy);
		}
		else if (distBetweenTwoPoints(s.x, s.y, centroid.x, centroid.y) > 9)
		{
			orderDroidLoc(s, DORDER_MOVE, centroid.x, centroid.y);
		}
		else
		{
			orderDroidLoc(s, DORDER_SCOUT, stepGoal.x, stepGoal.y);
		}
	}
}

function aoaRunVtolTick()
{
	const vtols = enumGroup(grpVtols);
	if (vtols.length === 0)
	{
		return;
	}

	const readyVtols = [];
	const pads = enumStruct(me, REARM_PAD);

	for (let i = 0; i < vtols.length; ++i)
	{
		const v = vtols[i];
		if (v.armed < 20 || v.health < 55 || (v.fuel !== null && v.fuel < 25))
		{
			if (pads.length > 0 && v.order !== DORDER_REARM)
			{
				orderDroidObj(v, DORDER_REARM, pads[i % pads.length]);
			}
			continue;
		}
		if (v.armed >= 80 && v.health >= 75 && (v.fuel === null || v.fuel >= 60))
		{
			readyVtols.push(v);
		}
	}

	// Strike in coordinated squadrons (>= 3 VTOLs) against scouted enemy artillery, derricks, or factories
	if (readyVtols.length < 3)
	{
		return;
	}

	const target = aoaChooseBestAssaultTarget();
	if (!target)
	{
		return;
	}

	for (let i = 0; i < readyVtols.length; ++i)
	{
		orderDroidLoc(readyVtols[i], DORDER_SCOUT, target.x, target.y);
	}
}
