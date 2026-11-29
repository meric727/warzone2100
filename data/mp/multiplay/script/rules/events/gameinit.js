function eventGameInit()
{
	//From script/rules/setupgame.js
	setupGame();

	//From script/rules/printsettings.js
	queue("printGameSettings", TICK_TIME);

	//From script/rules/oildrum.js
	oilDrumInit();

	//global function, doc/js-functions
	hackNetOff();

	//From script/setup/setupscavenger.js
	setupScavenger();

	for (let playnum = 0; playnum < maxPlayers; ++playnum)
	{
		//From script/setup/powermodifier.js
		setupPowerModifier(playnum);

		//From script/setup/droidlimit.js
		droidLimit(playnum);

		//From script/setup/setupstructure.js
		setupStructure(playnum);

		//From script/setup/setupstructurelimit.js
		setupStructureLimit(playnum);

		//From script/setup/setupresearch.js
		setupResearch(playnum);

		//From script/setup/setupcomponents.js
		setupComponents(playnum);

		//From script/setup/setupbase.js
		setupBase(playnum);

		//From script/setup/setuptechlevels.js
		setupTechLevel(playnum);

	}

	applyLimitSet();	// set limit options

	hackNetOn();

	//Structures might have been removed so we need to update the reticule button states again
	//From script/rules/reticule.js
	queue("setMainReticule", TICK_TIME);

	if (tilesetType === "URBAN" || tilesetType === "ROCKIES")
	{
		setTimer("weatherCycle", 45000);
	}
	setTimer("autoSave", 10*60*1000);
	setTimer("aiFuelDepotSupport", 12000);

	if (challenge)
	{
		setMissionTime(0, TIMER_COUNTUP);
	}
}

function aiFuelDepotSupport()
{
	hackNetOff();
	for (let p = 0; p < maxPlayers; ++p)
	{
		if (!playerData[p] || !playerData[p].isAI || playerData[p].scriptName === "ageofai.js")
		{
			continue;
		}
		if (!isStructureAvailable("A0FuelDepot", p))
		{
			continue;
		}
		const facs = enumStruct(p, FACTORY);
		const gens = enumStruct(p, POWER_GEN);
		const depots = enumStruct(p, FUEL_DEPOT);
		const targetDepots = Math.min(3, Math.max(1, facs.length));
		if (facs.length > 0 && gens.length > 0 && depots.length < targetDepots && playerPower(p) > 120)
		{
			const anchor = facs[0];
			const trucks = enumDroid(p, DROID_CONSTRUCT);
			for (let i = 0; i < trucks.length; ++i)
			{
				const t = trucks[i];
				if (t.order !== DORDER_BUILD && t.order !== DORDER_HELPBUILD)
				{
					const loc = pickStructLocation(t, "A0FuelDepot", anchor.x, anchor.y, 1);
					if (loc)
					{
						orderDroidBuild(t, DORDER_BUILD, "A0FuelDepot", loc.x, loc.y);
						break;
					}
				}
			}
		}
		// Route low-fuel vehicles (< 22%) of legacy AIs to their nearest built Fuel Depot
		const builtDepots = [];
		for (let i = 0; i < depots.length; ++i)
		{
			if (depots[i].status === BUILT)
			{
				builtDepots.push(depots[i]);
			}
		}
		if (builtDepots.length > 0)
		{
			const units = enumDroid(p, DROID_ANY);
			for (let i = 0; i < units.length; ++i)
			{
				const u = units[i];
				if (u.fuel !== null && !isVTOL(u) && u.fuel < 22 && u.order !== DORDER_BUILD && u.order !== DORDER_REPAIR)
				{
					const dp = builtDepots[i % builtDepots.length];
					if (distBetweenTwoPoints(u.x, u.y, dp.x, dp.y) > 2)
					{
						const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
						for (let d = 0; d < dirs.length; ++d)
						{
							const nx = dp.x + dirs[d][0];
							const ny = dp.y + dirs[d][1];
							if (droidCanReach(u, nx, ny))
							{
								orderDroidLoc(u, DORDER_MOVE, nx, ny);
								break;
							}
						}
					}
				}
			}
		}
	}
	hackNetOn();
}
