// Honest Scouting & Reconnaissance Memory (inspired by Empire-Earth-Age-of-AI dll/ai/intel.c)
// Strictly uses `me` visibility filters — zero fog-of-war cheating.

function aoaEstimateDroidPower(droid)
{
	if (!droid)
	{
		return 0;
	}
	if (droid.droidType === DROID_CONSTRUCT || droid.droidType === DROID_REPAIR)
	{
		return 0;
	}
	const hpFactor = Math.max(25, droid.health || 100);
	const bodyBonus = (droid.cost && droid.cost > 0) ? droid.cost : 120;
	return Math.round((bodyBonus * hpFactor) / 100);
}

function aoaEstimateStructureDefensePower(struc)
{
	if (!struc || struc.stattype !== DEFENSE || struc.status !== BUILT)
	{
		return 0;
	}
	const hpFactor = Math.max(25, struc.health || 100);
	const baseVal = struc.canHitGround ? 240 : 80;
	return Math.round((baseVal * hpFactor) / 100);
}

function aoaRecordEnemyStructure(struc)
{
	if (!struc || struc.player === me || allianceExistsBetween(me, struc.player))
	{
		return;
	}
	const key = struc.x + "_" + struc.y;
	aoaEnemyStructureMemory[key] = {
		x: struc.x,
		y: struc.y,
		player: struc.player,
		stattype: struc.stattype,
		seenAt: gameTime
	};
}

function aoaPrimaryGroundPropulsion()
{
	if (componentAvailable("Propulsion", "hover01"))
	{
		return "hover01";
	}
	if (componentAvailable("Propulsion", "HalfTrack"))
	{
		return "HalfTrack";
	}
	return "wheeled01";
}

function aoaUpdateIntelTick()
{
	let visibleEnemyPower = 0;
	let tanks = 0;
	let cyborgs = 0;
	let vtols = 0;

	for (let p = 0; p < maxPlayers; ++p)
	{
		if (p === me || allianceExistsBetween(me, p))
		{
			continue;
		}

		// STRICT FAIR PLAY: pass `me` as 3rd argument so only scouted/visible objects are returned!
		const seenStructs = enumStruct(p, ALL_PLAYERS, me);
		for (let i = 0; i < seenStructs.length; ++i)
		{
			aoaRecordEnemyStructure(seenStructs[i]);
		}

		const seenDroids = enumDroid(p, DROID_ANY, me);
		for (let i = 0; i < seenDroids.length; ++i)
		{
			const d = seenDroids[i];
			visibleEnemyPower += aoaEstimateDroidPower(d);
			if (isVTOL(d))
			{
				vtols += 1;
			}
			else if (d.droidType === DROID_CYBORG)
			{
				cyborgs += 1;
			}
			else if (d.droidType === DROID_WEAPON)
			{
				tanks += 1;
			}
		}
	}

	// Prune stale building memories if our units currently have vision of that tile and nothing enemy stands there
	const memKeys = Object.keys(aoaEnemyStructureMemory);
	for (let i = 0; i < memKeys.length; ++i)
	{
		const key = memKeys[i];
		const entry = aoaEnemyStructureMemory[key];
		if (!entry)
		{
			continue;
		}
		const nearOurs = enumRange(entry.x, entry.y, 6, me, true);
		if (nearOurs.length > 0)
		{
			const nearEnemy = enumRange(entry.x, entry.y, 2, ENEMIES, true);
			let stillStanding = false;
			for (let j = 0; j < nearEnemy.length; ++j)
			{
				if (nearEnemy[j].type === STRUCTURE)
				{
					stillStanding = true;
					break;
				}
			}
			if (!stillStanding)
			{
				delete aoaEnemyStructureMemory[key];
			}
		}
	}

	// Remember peak scouted enemy army power for 8 minutes (decaying gradually if unseen, like intel.c)
	if (visibleEnemyPower >= aoaKnownEnemyPower || gameTime - aoaKnownEnemySeenAt > 480000)
	{
		aoaKnownEnemyPower = visibleEnemyPower;
		aoaKnownEnemySeenAt = gameTime;
	}
	else
	{
		aoaKnownEnemyPower = Math.max(visibleEnemyPower, Math.floor(aoaKnownEnemyPower * 0.94));
	}

	if (tanks + cyborgs + vtols > 0)
	{
		aoaEnemyTankCount = tanks;
		aoaEnemyCyborgCount = cyborgs;
		aoaEnemyVtolCount = vtols;
	}

	// Dispatch active scouts so the AI discovers enemy territory honestly like a human player
	const scouts = enumGroup(grpScouts);
	for (let i = 0; i < scouts.length; ++i)
	{
		const s = scouts[i];
		if (s.health < 55)
		{
			aoaRetreatDamagedDroid(s);
			continue;
		}
		if (!s.order || s.order === DORDER_STOP)
		{
			aoaDispatchScout(s);
		}
	}
}

function aoaDispatchScout(scout)
{
	if (!scout)
	{
		return;
	}
	const candidates = [];

	if (aoaTerritoryPlan)
	{
		const contested = aoaTerritoryPlan.contestedOils || [];
		for (let i = 0; i < contested.length; ++i)
		{
			candidates.push(contested[i]);
		}
		const chokes = aoaTerritoryPlan.frontChokes || [];
		for (let i = 0; i < chokes.length; ++i)
		{
			candidates.push(chokes[i]);
		}
	}

	// Also explore public map start locations honestly with scouts to discover where opponents spawned
	for (let p = 0; p < startPositions.length; ++p)
	{
		if (p !== me && !allianceExistsBetween(me, p) && startPositions[p])
		{
			candidates.push(startPositions[p]);
		}
	}

	const blips = enumBlips(me);
	for (let i = 0; i < blips.length; ++i)
	{
		candidates.push(blips[i]);
	}

	if (candidates.length === 0)
	{
		candidates.push({ x: Math.floor(mapWidth / 2), y: Math.floor(mapHeight / 2) });
	}

	for (let tries = 0; tries < candidates.length; ++tries)
	{
		const idx = (aoaScoutSectorIndex + tries) % candidates.length;
		const pt = candidates[idx];
		if (pt && safeDest(me, pt.x, pt.y) && droidCanReach(scout, pt.x, pt.y))
		{
			aoaScoutSectorIndex = (idx + 1) % candidates.length;
			orderDroidLoc(scout, DORDER_MOVE, pt.x, pt.y);
			return;
		}
	}

	// Fallback: cautious recon toward next start position using threat-avoiding DORDER_MOVE
	const fallback = candidates[aoaScoutSectorIndex % candidates.length];
	aoaScoutSectorIndex = (aoaScoutSectorIndex + 1) % candidates.length;
	if (fallback && droidCanReach(scout, fallback.x, fallback.y))
	{
		orderDroidLoc(scout, DORDER_MOVE, fallback.x, fallback.y);
	}
}

function aoaChooseBestAssaultTarget()
{
	// Priority 1: Exposed enemy oil derricks we have honestly scouted (starve enemy economy!)
	if (aoaTerritoryPlan && aoaTerritoryPlan.enemyOils && aoaTerritoryPlan.enemyOils.length > 0)
	{
		return aoaTerritoryPlan.enemyOils[0];
	}

	// Priority 2: Scouted enemy production/economy structures from C++ analysis or scouting memory
	if (aoaTerritoryPlan && aoaTerritoryPlan.enemyBases && aoaTerritoryPlan.enemyBases.length > 0)
	{
		return aoaTerritoryPlan.enemyBases[0];
	}

	let bestMem = null;
	let bestDist = 999999;
	const memKeys = Object.keys(aoaEnemyStructureMemory);
	for (let i = 0; i < memKeys.length; ++i)
	{
		const entry = aoaEnemyStructureMemory[memKeys[i]];
		if (!entry || allianceExistsBetween(me, entry.player))
		{
			continue;
		}
		const d = distBetweenTwoPoints(aoaBase.x, aoaBase.y, entry.x, entry.y);
		if (d < bestDist)
		{
			bestDist = d;
			bestMem = entry;
		}
	}
	if (bestMem)
	{
		return bestMem;
	}

	// Priority 3: Sensor radar blips
	const blips = enumBlips(me);
	if (blips.length > 0)
	{
		return blips[0];
	}

	// Priority 4: Unexplored opponent start positions (march to discover if scouts haven't reached yet)
	for (let p = 0; p < startPositions.length; ++p)
	{
		if (p !== me && !allianceExistsBetween(me, p) && startPositions[p])
		{
			if (propulsionCanReach("wheeled01", aoaBase.x, aoaBase.y, startPositions[p].x, startPositions[p].y))
			{
				return startPositions[p];
			}
		}
	}
	return { x: Math.floor(mapWidth / 2), y: Math.floor(mapHeight / 2) };
}
