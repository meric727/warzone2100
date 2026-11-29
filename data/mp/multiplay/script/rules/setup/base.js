function setupBase(player)	// inside hackNetOff()
{
	if (baseType === CAMP_CLEAN)
	{
		setPower(1300, player);
		completeResearchOnTime(cleanTech, player);
		removeBaseStructures(player);
	}
	else if (baseType === CAMP_BASE)
	{
		setPower(2500, player);
		completeResearchOnTime(timeBaseTech, player);
		removeBaseStructures(player);
	}
	else // CAMP_WALLS
	{
		setPower(2500, player);
		completeResearchOnTime(timeAdvancedBaseTech, player);
	}
}

function removeBaseStructures(player)
{
	for (const structure of enumStruct(player))
	{
		if (shouldRemoveBaseStructure(structure.stattype, player))
		{
			removeObject(structure);
		}
	}
}

function shouldRemoveBaseStructure(stattype, player)
{
	const isInsaneCheatAllowed = playerData[player].difficulty === INSANE
		&& (!playerData[player].scriptName || playerData[player].scriptName !== "ageofai.js");

	if (baseType === CAMP_CLEAN && !isInsaneCheatAllowed)
	{
		return true; // remove everything
	}
	else if (baseType === CAMP_CLEAN && isInsaneCheatAllowed)
	{
		return stattype !== WALL
			&& stattype !== DEFENSE
			&& stattype !== GATE
			&& stattype !== RESOURCE_EXTRACTOR;
	}
	else if (baseType === CAMP_BASE && !isInsaneCheatAllowed)
	{
		return stattype === WALL
			|| stattype === DEFENSE
			|| stattype === GATE
			|| stattype === CYBORG_FACTORY
			|| stattype === COMMAND_CONTROL;
	}
	else if (baseType === CAMP_BASE && isInsaneCheatAllowed)
	{
		return stattype === CYBORG_FACTORY
			|| stattype === COMMAND_CONTROL;
	}
	else // CAMP_WALLS
	{
		return false; // don't remove anything
	}
}
