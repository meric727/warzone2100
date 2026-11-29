// Territory Voronoi, Dinic Min-Cut Base Ring & Border Choke Fortification
// Inspired by Empire-Earth-Age-of-AI dll/ai/territories.c, fronts.c, ringfit.c, and mines.c

function aoaPickAvailableDefense(preferAA)
{
	const list = preferAA ? _AOA_DEFENSES_AA : _AOA_DEFENSES_DIRECT;
	for (let i = 0; i < list.length; ++i)
	{
		if (isStructureAvailable(list[i], me))
		{
			return list[i];
		}
	}
	return null;
}

function aoaRefreshTerritoryAndRing()
{
	const prop = aoaPrimaryGroundPropulsion();
	aoaTerritoryPlan = aiAnalyzeTerritories(prop, aoaBase.x, aoaBase.y);
	if (aoaTerritoryPlan && aoaTerritoryPlan.musterPoint)
	{
		aoaMusterPoint = aoaTerritoryPlan.musterPoint;
	}

	// Recompute Dinic min-cut base enclosure around our base & nearby derricks
	aoaRingPlan = aiPlanBaseRing("wheeled01", aoaBase.x, aoaBase.y);

	// Clean expired oil truck claims ("no crowds at the mines" — at most 1 truck per free oil)
	const claimKeys = Object.keys(aoaOilClaims);
	for (let i = 0; i < claimKeys.length; ++i)
	{
		const k = claimKeys[i];
		const claim = aoaOilClaims[k];
		if (!claim || gameTime - claim.time > 25000)
		{
			delete aoaOilClaims[k];
		}
	}

	// Check Economy Emergency recovery mode (like Age of AI's "Rebuilding a lost economy")
	const totalTrucks = groupSize(grpBaseTrucks) + groupSize(grpExpandTrucks);
	const derrickCount = enumStruct(me, RESOURCE_EXTRACTOR).length;
	aoaEconomyEmergency = (gameTime > 120000 && (totalTrucks < 2 || (derrickCount === 0 && playerPower(me) < 250)));
}

function aoaClaimFreeOilForTruck(truck)
{
	if (!truck || !aoaTerritoryPlan)
	{
		return false;
	}

	const oilPools = [];
	const safeList = aoaTerritoryPlan.safeOils || [];
	for (let i = 0; i < safeList.length; ++i)
	{
		oilPools.push(safeList[i]);
	}

	// Only send unescorted trucks to contested oils if we are not in Muster emergency and safe oils are exhausted
	if (!aoaMusterActive && safeList.length === 0)
	{
		const contested = aoaTerritoryPlan.contestedOils || [];
		for (let i = 0; i < contested.length; ++i)
		{
			if (safeDest(me, contested[i].x, contested[i].y))
			{
				oilPools.push(contested[i]);
			}
		}
	}

	let bestOil = null;
	let bestDist = 999999;
	for (let i = 0; i < oilPools.length; ++i)
	{
		const oil = oilPools[i];
		const key = oil.x + "_" + oil.y;
		const existingClaim = aoaOilClaims[key];
		if (existingClaim && existingClaim.droidId !== truck.id && gameTime - existingClaim.time < 20000)
		{
			continue; // Another truck is already walking to this oil ("No crowds at the mines")
		}
		if (!droidCanReach(truck, oil.x, oil.y))
		{
			continue;
		}
		const d = distBetweenTwoPoints(truck.x, truck.y, oil.x, oil.y);
		if (d < bestDist)
		{
			bestDist = d;
			bestOil = oil;
		}
	}

	if (bestOil)
	{
		const key = bestOil.x + "_" + bestOil.y;
		aoaOilClaims[key] = { droidId: truck.id, time: gameTime };
		orderDroidBuild(truck, DORDER_BUILD, _AOA_STRUCTS.derrick, bestOil.x, bestOil.y);
		return true;
	}
	return false;
}

function aoaMaybeGuardOutlyingDerrick(derrick, truck)
{
	if (!derrick || !truck || playerPower(me) < 280)
	{
		return;
	}
	const distBase = distBetweenTwoPoints(derrick.x, derrick.y, aoaBase.x, aoaBase.y);
	if (distBase < 16)
	{
		return; // Inside main base ring
	}
	const nearbyDefs = enumRange(derrick.x, derrick.y, 7, me, true);
	for (let i = 0; i < nearbyDefs.length; ++i)
	{
		if (nearbyDefs[i].type === STRUCTURE && nearbyDefs[i].stattype === DEFENSE)
		{
			return; // Already guarded
		}
	}
	const defStat = aoaPickAvailableDefense(false);
	if (!defStat)
	{
		return;
	}
	const loc = pickStructLocation(truck, defStat, derrick.x, derrick.y, 1);
	if (loc && safeDest(me, loc.x, loc.y))
	{
		orderDroidBuild(truck, DORDER_BUILD, defStat, loc.x, loc.y);
	}
}

function aoaBuildChokeAndRingDefenses(truck)
{
	if (!truck || playerPower(me) < 300 || aoaEconomyEmergency)
	{
		return false;
	}

	const needAA = aoaEnemyVtolCount >= 2 && enumStruct(me, DEFENSE).length >= 2;
	const defStat = aoaPickAvailableDefense(needAA) || aoaPickAvailableDefense(false);
	if (!defStat)
	{
		return false;
	}

	const myDefenses = enumStruct(me, DEFENSE);

	// 1. Fortify Dinic min-cut base perimeter tower anchors first (gate flanks & shortest necks)
	if (aoaRingPlan && aoaRingPlan.towerTiles && myDefenses.length < 10)
	{
		const towers = aoaRingPlan.towerTiles;
		for (let i = 0; i < towers.length; ++i)
		{
			const t = towers[i];
			if (!safeDest(me, t.x, t.y) || !droidCanReach(truck, t.x, t.y))
			{
				continue;
			}
			let occupied = false;
			for (let j = 0; j < myDefenses.length; ++j)
			{
				if (distBetweenTwoPoints(myDefenses[j].x, myDefenses[j].y, t.x, t.y) <= 4)
				{
					occupied = true;
					break;
				}
			}
			if (occupied)
			{
				continue;
			}
			if (structureCanFit(defStat, t.x, t.y))
			{
				orderDroidBuild(truck, DORDER_BUILD, defStat, t.x, t.y);
				return true;
			}
			const nearLoc = pickStructLocation(truck, defStat, t.x, t.y, 1);
			if (nearLoc && distBetweenTwoPoints(nearLoc.x, nearLoc.y, t.x, t.y) <= 3)
			{
				orderDroidBuild(truck, DORDER_BUILD, defStat, nearLoc.x, nearLoc.y);
				return true;
			}
		}
	}

	// 2. Lay Dinic min-cut gates and walls across narrow choke necks once core economy is solid
	if (aoaRingPlan && playerPower(me) > 500 && myDefenses.length >= 2)
	{
		if (isStructureAvailable(_AOA_STRUCTS.gate, me) && aoaRingPlan.gateTiles)
		{
			for (let i = 0; i < aoaRingPlan.gateTiles.length; ++i)
			{
				const gt = aoaRingPlan.gateTiles[i];
				if (safeDest(me, gt.x, gt.y) && structureCanFit(_AOA_STRUCTS.gate, gt.x, gt.y) && droidCanReach(truck, gt.x, gt.y))
				{
					orderDroidBuild(truck, DORDER_BUILD, _AOA_STRUCTS.gate, gt.x, gt.y);
					return true;
				}
			}
		}
		if (isStructureAvailable(_AOA_STRUCTS.wall, me) && aoaRingPlan.wallTiles && aoaRingPlan.cutLength <= 28)
		{
			for (let i = 0; i < aoaRingPlan.wallTiles.length; ++i)
			{
				const wt = aoaRingPlan.wallTiles[i];
				if (safeDest(me, wt.x, wt.y) && structureCanFit(_AOA_STRUCTS.wall, wt.x, wt.y) && droidCanReach(truck, wt.x, wt.y))
				{
					orderDroidBuild(truck, DORDER_BUILD, _AOA_STRUCTS.wall, wt.x, wt.y);
					return true;
				}
			}
		}
	}

	// 3. Fortify forward territory choke points guarding our borders
	if (aoaTerritoryPlan && aoaTerritoryPlan.frontChokes && playerPower(me) > 420)
	{
		const chokes = aoaTerritoryPlan.frontChokes;
		for (let i = 0; i < chokes.length; ++i)
		{
			const ck = chokes[i];
			if (!safeDest(me, ck.x, ck.y) || !droidCanReach(truck, ck.x, ck.y))
			{
				continue;
			}
			let countNear = 0;
			for (let j = 0; j < myDefenses.length; ++j)
			{
				if (distBetweenTwoPoints(myDefenses[j].x, myDefenses[j].y, ck.x, ck.y) <= 6)
				{
					countNear += 1;
				}
			}
			if (countNear >= 2)
			{
				continue;
			}
			const loc = pickStructLocation(truck, defStat, ck.x, ck.y, 1);
			if (loc && distBetweenTwoPoints(loc.x, loc.y, ck.x, ck.y) <= 5)
			{
				orderDroidBuild(truck, DORDER_BUILD, defStat, loc.x, loc.y);
				return true;
			}
		}
	}

	return false;
}

function aoaRunExpandAndFortifyTick()
{
	if (!aoaTerritoryPlan)
	{
		aoaRefreshTerritoryAndRing();
	}

	// First help finish any damaged or half-built friendly structures near trucks
	const expandTrucks = enumGroup(grpExpandTrucks);
	for (let i = 0; i < expandTrucks.length; ++i)
	{
		const truck = expandTrucks[i];
		if (truck.health < 45)
		{
			aoaRetreatDamagedDroid(truck);
			continue;
		}
		if (truck.order === DORDER_BUILD || truck.order === DORDER_HELPBUILD || truck.order === DORDER_LINEBUILD)
		{
			continue;
		}
		if (aoaClaimFreeOilForTruck(truck))
		{
			continue;
		}
		aoaBuildChokeAndRingDefenses(truck);
	}
}
