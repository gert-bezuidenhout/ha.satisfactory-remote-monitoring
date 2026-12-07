const slug = value => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const amount = (hass, value) => {
  const number = value != null && String(value).trim() ? Number(value) : NaN;
  return Number.isFinite(number) ? number.toLocaleString(hass.language) : "-";
};

export function stockRecords(hass, config = {}) {
  const records = [];
  for (const state of Object.values(hass.states || {})) {
    if (!state.entity_id?.startsWith("sensor.")) continue;
    if (config.entity_prefix && !state.entity_id.startsWith(config.entity_prefix)) continue;
    const attrs = state.attributes || {};
    const device = hass.entities?.[state.entity_id]?.device_id;
    if (config.device_id && device !== config.device_id) continue;
    if (Array.isArray(attrs.stock_inventory)) {
      const inventory = new Map();
      for (const stack of attrs.stock_inventory) {
        if (!stack || typeof stack.ClassName !== "string") continue;
        const number = typeof stack.Amount === "number" && Number.isFinite(stack.Amount) ? stack.Amount : NaN;
        const previous = inventory.get(stack.ClassName);
        inventory.set(stack.ClassName, {
          key: stack.ClassName, name: stack.Name || stack.ClassName,
          value: (previous?.value ?? 0) + number,
        });
      }
      for (const item of inventory.values()) records.push({
        ...item, id: state.entity_id, slug: slug(item.name), source: "player",
        server: device || attrs.friendly_name?.match(/^Satisfactory\s*\([^)]*\)/i)?.[0] || config.entity_prefix || "Satisfactory",
        location: "Player · " + (attrs.stock_player || "Unknown") +
          (attrs.stock_player_online === false ? " (offline)" : ""),
      });
    }
    const match = /_(world|depot)_stock$/.exec(state.entity_id);
    const drop = state.entity_id.endsWith("_getdroppod_response_records");
    if (!attrs.stock_source && !match && !drop) continue;
    const source = attrs.stock_source || match?.[1] || "crash";
    const suffix = source === "crash" ? "getdroppod_response_records" : source + "_stock";
    const label = (attrs.friendly_name || state.entity_id.split(".")[1])
      .replace(/^Satisfactory\s*\([^)]*\)\s*/i, "")
      .replace(/ (?:world|depot) stock$/i, "");
    const name = source === "crash" ? "Drop Pods Reported" : attrs.stock_name || label;
    const itemSlug = slug(name);
    const key = attrs.stock_item || itemSlug;
    const server = device || attrs.friendly_name?.match(/^Satisfactory\s*\([^)]*\)/i)?.[0] || config.entity_prefix || "Satisfactory";
    const location = attrs.stock_location || (source === "depot" ? "Dimensional Depot" : source === "world" ? "World stock" : "Crash sites");
    const base = state.entity_id.replace(/_stock$/, "");
    records.push({
      id: state.entity_id, key, slug: itemSlug, name, source, location, server,
      locationId: attrs.stock_container || location,
      value: state.state,
      capacity: source === "depot" ? hass.states[base + "_capacity"]?.state : undefined,
      fill: source === "depot" ? hass.states[base + "_fill"]?.state : undefined,
      low: hass.states[state.entity_id.replace(/^sensor\./, "binary_sensor.") + "_low_stock"]?.state === "on",
    });
  }
  // Container metadata carries the item class. Reuse the item display name where available.
  const names = new Map(records.filter(row => row.source !== "storage").map(row => [row.key, row.name]));
  for (const row of records) if (row.source === "storage" && names.has(row.key)) {
    row.name = names.get(row.key);
    row.slug = slug(row.name);
  }
  return records.sort((a, b) => a.name.localeCompare(b.name) || a.location.localeCompare(b.location));
}

const stockImages = {
  "BP_EqDescZipLine_C": "BP_EqDescZipLine_C.webp",
  "zipline": "BP_EqDescZipLine_C.webp",
  "BP_EquipmentDescriptorCandyCane_C": "BP_EquipmentDescriptorCandyCane_C.webp",
  "candy_cane_basher": "BP_EquipmentDescriptorCandyCane_C.webp",
  "BP_EquipmentDescriptorGasmask_C": "BP_EquipmentDescriptorGasmask_C.webp",
  "gas_mask": "BP_EquipmentDescriptorGasmask_C.webp",
  "BP_EquipmentDescriptorHazmatSuit_C": "BP_EquipmentDescriptorHazmatSuit_C.webp",
  "hazmat_suit": "BP_EquipmentDescriptorHazmatSuit_C.webp",
  "BP_EquipmentDescriptorHoverPack_C": "BP_EquipmentDescriptorHoverPack_C.webp",
  "hoverpack": "BP_EquipmentDescriptorHoverPack_C.webp",
  "BP_EquipmentDescriptorJetPack_C": "BP_EquipmentDescriptorJetPack_C.webp",
  "jetpack": "BP_EquipmentDescriptorJetPack_C.webp",
  "BP_EquipmentDescriptorJumpingStilts_C": "BP_EquipmentDescriptorJumpingStilts_C.webp",
  "blade_runners": "BP_EquipmentDescriptorJumpingStilts_C.webp",
  "BP_EquipmentDescriptorNobeliskDetonator_C": "BP_EquipmentDescriptorNobeliskDetonator_C.webp",
  "nobelisk_detonator": "BP_EquipmentDescriptorNobeliskDetonator_C.webp",
  "BP_EquipmentDescriptorObjectScanner_C": "BP_EquipmentDescriptorObjectScanner_C.webp",
  "object_scanner": "BP_EquipmentDescriptorObjectScanner_C.webp",
  "BP_EquipmentDescriptorRifle_C": "BP_EquipmentDescriptorRifle_C.webp",
  "rifle": "BP_EquipmentDescriptorRifle_C.webp",
  "BP_EquipmentDescriptorShockShank_C": "BP_EquipmentDescriptorShockShank_C.webp",
  "xeno_zapper": "BP_EquipmentDescriptorShockShank_C.webp",
  "BP_EquipmentDescriptorStunSpear_C": "BP_EquipmentDescriptorStunSpear_C.webp",
  "xeno_basher": "BP_EquipmentDescriptorStunSpear_C.webp",
  "BP_ItemDescriptorPortableMiner_C": "BP_ItemDescriptorPortableMiner_C.webp",
  "portable_miner": "BP_ItemDescriptorPortableMiner_C.webp",
  "Desc_AlienDNACapsule_C": "Desc_AlienDNACapsule_C.webp",
  "alien_dna_capsule": "Desc_AlienDNACapsule_C.webp",
  "Desc_AlienPowerFuel_C": "Desc_AlienPowerFuel_C.webp",
  "alien_power_matrix": "Desc_AlienPowerFuel_C.webp",
  "Desc_AlienProtein_C": "Desc_AlienProtein_C.webp",
  "alien_protein": "Desc_AlienProtein_C.webp",
  "Desc_AluminaSolution_C": "Desc_AluminaSolution_C.webp",
  "alumina_solution": "Desc_AluminaSolution_C.webp",
  "Desc_AluminumCasing_C": "Desc_AluminumCasing_C.webp",
  "aluminum_casing": "Desc_AluminumCasing_C.webp",
  "Desc_AluminumIngot_C": "Desc_AluminumIngot_C.webp",
  "aluminum_ingot": "Desc_AluminumIngot_C.webp",
  "Desc_AluminumPlate_C": "Desc_AluminumPlate_C.webp",
  "alclad_aluminum_sheet": "Desc_AluminumPlate_C.webp",
  "Desc_AluminumPlateReinforced_C": "Desc_AluminumPlateReinforced_C.webp",
  "heat_sink": "Desc_AluminumPlateReinforced_C.webp",
  "Desc_AluminumScrap_C": "Desc_AluminumScrap_C.webp",
  "aluminum_scrap": "Desc_AluminumScrap_C.webp",
  "Desc_Battery_C": "Desc_Battery_C.webp",
  "battery": "Desc_Battery_C.webp",
  "Desc_Berry_C": "Desc_Berry_C.webp",
  "paleberry": "Desc_Berry_C.webp",
  "Desc_Biofuel_C": "Desc_Biofuel_C.webp",
  "solid_biofuel": "Desc_Biofuel_C.webp",
  "Desc_Cable_C": "Desc_Cable_C.webp",
  "cable": "Desc_Cable_C.webp",
  "Desc_CandyCane_C": "Desc_CandyCane_C.webp",
  "candy_cane": "Desc_CandyCane_C.webp",
  "Desc_CartridgeChaos_C": "Desc_CartridgeChaos_C.webp",
  "turbo_rifle_ammo": "Desc_CartridgeChaos_C.webp",
  "Desc_CartridgeSmartProjectile_C": "Desc_CartridgeSmartProjectile_C.webp",
  "homing_rifle_ammo": "Desc_CartridgeSmartProjectile_C.webp",
  "Desc_CartridgeStandard_C": "Desc_CartridgeStandard_C.webp",
  "rifle_ammo": "Desc_CartridgeStandard_C.webp",
  "Desc_Cement_C": "Desc_Cement_C.webp",
  "concrete": "Desc_Cement_C.webp",
  "Desc_Chainsaw_C": "Desc_Chainsaw_C.webp",
  "chainsaw": "Desc_Chainsaw_C.webp",
  "Desc_CircuitBoard_C": "Desc_CircuitBoard_C.webp",
  "circuit_board": "Desc_CircuitBoard_C.webp",
  "Desc_CircuitBoardHighSpeed_C": "Desc_CircuitBoardHighSpeed_C.webp",
  "ai_limiter": "Desc_CircuitBoardHighSpeed_C.webp",
  "Desc_Coal_C": "Desc_Coal_C.webp",
  "coal": "Desc_Coal_C.webp",
  "Desc_CompactedCoal_C": "Desc_CompactedCoal_C.webp",
  "compacted_coal": "Desc_CompactedCoal_C.webp",
  "Desc_Computer_C": "Desc_Computer_C.webp",
  "computer": "Desc_Computer_C.webp",
  "Desc_ComputerSuper_C": "Desc_ComputerSuper_C.webp",
  "supercomputer": "Desc_ComputerSuper_C.webp",
  "Desc_CoolingSystem_C": "Desc_CoolingSystem_C.webp",
  "cooling_system": "Desc_CoolingSystem_C.webp",
  "Desc_CopperDust_C": "Desc_CopperDust_C.webp",
  "copper_powder": "Desc_CopperDust_C.webp",
  "Desc_CopperIngot_C": "Desc_CopperIngot_C.webp",
  "copper_ingot": "Desc_CopperIngot_C.webp",
  "Desc_CopperSheet_C": "Desc_CopperSheet_C.webp",
  "copper_sheet": "Desc_CopperSheet_C.webp",
  "Desc_Crystal_C": "Desc_Crystal_C.webp",
  "blue_power_slug": "Desc_Crystal_C.webp",
  "Desc_Crystal_mk2_C": "Desc_Crystal_mk2_C.webp",
  "yellow_power_slug": "Desc_Crystal_mk2_C.webp",
  "Desc_Crystal_mk3_C": "Desc_Crystal_mk3_C.webp",
  "purple_power_slug": "Desc_Crystal_mk3_C.webp",
  "Desc_CrystalOscillator_C": "Desc_CrystalOscillator_C.webp",
  "crystal_oscillator": "Desc_CrystalOscillator_C.webp",
  "Desc_CrystalShard_C": "Desc_CrystalShard_C.webp",
  "power_shard": "Desc_CrystalShard_C.webp",
  "Desc_DarkEnergy_C": "Desc_DarkEnergy_C.webp",
  "dark_matter_residue": "Desc_DarkEnergy_C.webp",
  "Desc_DarkMatter_C": "Desc_DarkMatter_C.webp",
  "dark_matter_crystal": "Desc_DarkMatter_C.webp",
  "Desc_Diamond_C": "Desc_Diamond_C.webp",
  "diamonds": "Desc_Diamond_C.webp",
  "Desc_DissolvedSilica_C": "Desc_DissolvedSilica_C.webp",
  "dissolved_silica": "Desc_DissolvedSilica_C.webp",
  "Desc_ElectromagneticControlRod_C": "Desc_ElectromagneticControlRod_C.webp",
  "electromagnetic_control_rod": "Desc_ElectromagneticControlRod_C.webp",
  "Desc_Fabric_C": "Desc_Fabric_C.webp",
  "fabric": "Desc_Fabric_C.webp",
  "Desc_FicsiteIngot_C": "Desc_FicsiteIngot_C.webp",
  "ficsite_ingot": "Desc_FicsiteIngot_C.webp",
  "Desc_FicsiteMesh_C": "Desc_FicsiteMesh_C.webp",
  "ficsite_trigon": "Desc_FicsiteMesh_C.webp",
  "Desc_Ficsonium_C": "Desc_Ficsonium_C.webp",
  "ficsonium": "Desc_Ficsonium_C.webp",
  "Desc_FicsoniumFuelRod_C": "Desc_FicsoniumFuelRod_C.webp",
  "ficsonium_fuel_rod": "Desc_FicsoniumFuelRod_C.webp",
  "Desc_Filter_C": "Desc_Filter_C.webp",
  "gas_filter": "Desc_Filter_C.webp",
  "Desc_Fireworks_Projectile_01_C": "Desc_Fireworks_Projectile_01_C.webp",
  "sweet_fireworks": "Desc_Fireworks_Projectile_01_C.webp",
  "Desc_Fireworks_Projectile_02_C": "Desc_Fireworks_Projectile_02_C.webp",
  "fancy_fireworks": "Desc_Fireworks_Projectile_02_C.webp",
  "Desc_Fireworks_Projectile_03_C": "Desc_Fireworks_Projectile_03_C.webp",
  "sparkly_fireworks": "Desc_Fireworks_Projectile_03_C.webp",
  "Desc_FluidCanister_C": "Desc_FluidCanister_C.webp",
  "empty_canister": "Desc_FluidCanister_C.webp",
  "Desc_Fuel_C": "Desc_Fuel_C.webp",
  "packaged_fuel": "Desc_Fuel_C.webp",
  "Desc_GasTank_C": "Desc_GasTank_C.webp",
  "empty_fluid_tank": "Desc_GasTank_C.webp",
  "Desc_GenericBiomass_C": "Desc_GenericBiomass_C.webp",
  "biomass": "Desc_GenericBiomass_C.webp",
  "Desc_Gift_C": "Desc_Gift_C.webp",
  "ficsmas_gift": "Desc_Gift_C.webp",
  "Desc_GoldIngot_C": "Desc_GoldIngot_C.webp",
  "caterium_ingot": "Desc_GoldIngot_C.webp",
  "Desc_GolfCart_C": "Desc_GolfCart_C.webp",
  "factory_cartt": "Desc_GolfCart_C.webp",
  "Desc_GolfCartGold_C": "Desc_GolfCartGold_C.webp",
  "golden_factory_cartt": "Desc_GolfCartGold_C.webp",
  "Desc_Gunpowder_C": "Desc_Gunpowder_C.webp",
  "black_powder": "Desc_Gunpowder_C.webp",
  "Desc_GunpowderMK2_C": "Desc_GunpowderMK2_C.webp",
  "smokeless_powder": "Desc_GunpowderMK2_C.webp",
  "Desc_HardDrive_C": "Desc_HardDrive_C.webp",
  "hard_drive": "Desc_HardDrive_C.webp",
  "Desc_HatcherParts_C": "Desc_HatcherParts_C.webp",
  "hatcher_remains": "Desc_HatcherParts_C.webp",
  "Desc_HazmatFilter_C": "Desc_HazmatFilter_C.webp",
  "iodine_infused_filter": "Desc_HazmatFilter_C.webp",
  "Desc_HeavyOilResidue_C": "Desc_HeavyOilResidue_C.webp",
  "heavy_oil_residue": "Desc_HeavyOilResidue_C.webp",
  "Desc_HighSpeedConnector_C": "Desc_HighSpeedConnector_C.webp",
  "high_speed_connector": "Desc_HighSpeedConnector_C.webp",
  "Desc_HighSpeedWire_C": "Desc_HighSpeedWire_C.webp",
  "quickwire": "Desc_HighSpeedWire_C.webp",
  "Desc_HogParts_C": "Desc_HogParts_C.webp",
  "hog_remains": "Desc_HogParts_C.webp",
  "Desc_IonizedFuel_C": "Desc_IonizedFuel_C.webp",
  "ionized_fuel": "Desc_IonizedFuel_C.webp",
  "Desc_IronIngot_C": "Desc_IronIngot_C.webp",
  "iron_ingot": "Desc_IronIngot_C.webp",
  "Desc_IronPlate_C": "Desc_IronPlate_C.webp",
  "iron_plate": "Desc_IronPlate_C.webp",
  "Desc_IronPlateReinforced_C": "Desc_IronPlateReinforced_C.webp",
  "reinforced_iron_plate": "Desc_IronPlateReinforced_C.webp",
  "Desc_IronRod_C": "Desc_IronRod_C.webp",
  "iron_rod": "Desc_IronRod_C.webp",
  "Desc_IronScrew_C": "Desc_IronScrew_C.webp",
  "screws": "Desc_IronScrew_C.webp",
  "Desc_Leaves_C": "Desc_Leaves_C.webp",
  "leaves": "Desc_Leaves_C.webp",
  "Desc_LiquidBiofuel_C": "Desc_LiquidBiofuel_C.webp",
  "liquid_biofuel": "Desc_LiquidBiofuel_C.webp",
  "Desc_LiquidFuel_C": "Desc_LiquidFuel_C.webp",
  "fuel": "Desc_LiquidFuel_C.webp",
  "Desc_LiquidOil_C": "Desc_LiquidOil_C.webp",
  "crude_oil": "Desc_LiquidOil_C.webp",
  "Desc_LiquidTurboFuel_C": "Desc_LiquidTurboFuel_C.webp",
  "turbofuel": "Desc_LiquidTurboFuel_C.webp",
  "Desc_Medkit_C": "Desc_Medkit_C.webp",
  "medicinal_inhaler": "Desc_Medkit_C.webp",
  "Desc_ModularFrame_C": "Desc_ModularFrame_C.webp",
  "modular_frame": "Desc_ModularFrame_C.webp",
  "Desc_ModularFrameFused_C": "Desc_ModularFrameFused_C.webp",
  "fused_modular_frame": "Desc_ModularFrameFused_C.webp",
  "Desc_ModularFrameHeavy_C": "Desc_ModularFrameHeavy_C.webp",
  "heavy_modular_frame": "Desc_ModularFrameHeavy_C.webp",
  "Desc_ModularFrameLightweight_C": "Desc_ModularFrameLightweight_C.webp",
  "radio_control_unit": "Desc_ModularFrameLightweight_C.webp",
  "Desc_Motor_C": "Desc_Motor_C.webp",
  "motor": "Desc_Motor_C.webp",
  "Desc_MotorLightweight_C": "Desc_MotorLightweight_C.webp",
  "turbo_motor": "Desc_MotorLightweight_C.webp",
  "Desc_Mycelia_C": "Desc_Mycelia_C.webp",
  "mycelia": "Desc_Mycelia_C.webp",
  "Desc_NitricAcid_C": "Desc_NitricAcid_C.webp",
  "nitric_acid": "Desc_NitricAcid_C.webp",
  "Desc_NitrogenGas_C": "Desc_NitrogenGas_C.webp",
  "nitrogen_gas": "Desc_NitrogenGas_C.webp",
  "Desc_NobeliskCluster_C": "Desc_NobeliskCluster_C.webp",
  "cluster_nobelisk": "Desc_NobeliskCluster_C.webp",
  "Desc_NobeliskExplosive_C": "Desc_NobeliskExplosive_C.webp",
  "nobelisk": "Desc_NobeliskExplosive_C.webp",
  "Desc_NobeliskGas_C": "Desc_NobeliskGas_C.webp",
  "gas_nobelisk": "Desc_NobeliskGas_C.webp",
  "Desc_NobeliskNuke_C": "Desc_NobeliskNuke_C.webp",
  "nuke_nobelisk": "Desc_NobeliskNuke_C.webp",
  "Desc_NobeliskShockwave_C": "Desc_NobeliskShockwave_C.webp",
  "pulse_nobelisk": "Desc_NobeliskShockwave_C.webp",
  "Desc_NonFissibleUranium_C": "Desc_NonFissibleUranium_C.webp",
  "non_fissile_uranium": "Desc_NonFissibleUranium_C.webp",
  "Desc_NuclearFuelRod_C": "Desc_NuclearFuelRod_C.webp",
  "uranium_fuel_rod": "Desc_NuclearFuelRod_C.webp",
  "Desc_NuclearWaste_C": "Desc_NuclearWaste_C.webp",
  "uranium_waste": "Desc_NuclearWaste_C.webp",
  "Desc_Nut_C": "Desc_Nut_C.webp",
  "beryl_nut": "Desc_Nut_C.webp",
  "Desc_OreBauxite_C": "Desc_OreBauxite_C.webp",
  "bauxite": "Desc_OreBauxite_C.webp",
  "Desc_OreCopper_C": "Desc_OreCopper_C.webp",
  "copper_ore": "Desc_OreCopper_C.webp",
  "Desc_OreGold_C": "Desc_OreGold_C.webp",
  "caterium_ore": "Desc_OreGold_C.webp",
  "Desc_OreIron_C": "Desc_OreIron_C.webp",
  "iron_ore": "Desc_OreIron_C.webp",
  "Desc_OreUranium_C": "Desc_OreUranium_C.webp",
  "uranium": "Desc_OreUranium_C.webp",
  "Desc_PackagedAlumina_C": "Desc_PackagedAlumina_C.webp",
  "packaged_alumina_solution": "Desc_PackagedAlumina_C.webp",
  "Desc_PackagedBiofuel_C": "Desc_PackagedBiofuel_C.webp",
  "packaged_liquid_biofuel": "Desc_PackagedBiofuel_C.webp",
  "Desc_PackagedIonizedFuel_C": "Desc_PackagedIonizedFuel_C.webp",
  "packaged_ionized_fuel": "Desc_PackagedIonizedFuel_C.webp",
  "Desc_PackagedNitricAcid_C": "Desc_PackagedNitricAcid_C.webp",
  "packaged_nitric_acid": "Desc_PackagedNitricAcid_C.webp",
  "Desc_PackagedNitrogenGas_C": "Desc_PackagedNitrogenGas_C.webp",
  "packaged_nitrogen_gas": "Desc_PackagedNitrogenGas_C.webp",
  "Desc_PackagedOil_C": "Desc_PackagedOil_C.webp",
  "packaged_oil": "Desc_PackagedOil_C.webp",
  "Desc_PackagedOilResidue_C": "Desc_PackagedOilResidue_C.webp",
  "packaged_heavy_oil_residue": "Desc_PackagedOilResidue_C.webp",
  "Desc_PackagedRocketFuel_C": "Desc_PackagedRocketFuel_C.webp",
  "packaged_rocket_fuel": "Desc_PackagedRocketFuel_C.webp",
  "Desc_PackagedSulfuricAcid_C": "Desc_PackagedSulfuricAcid_C.webp",
  "packaged_sulfuric_acid": "Desc_PackagedSulfuricAcid_C.webp",
  "Desc_PackagedWater_C": "Desc_PackagedWater_C.webp",
  "packaged_water": "Desc_PackagedWater_C.webp",
  "Desc_Parachute_C": "Desc_Parachute_C.webp",
  "parachute": "Desc_Parachute_C.webp",
  "Desc_PetroleumCoke_C": "Desc_PetroleumCoke_C.webp",
  "petroleum_coke": "Desc_PetroleumCoke_C.webp",
  "Desc_Plastic_C": "Desc_Plastic_C.webp",
  "plastic": "Desc_Plastic_C.webp",
  "Desc_PlutoniumCell_C": "Desc_PlutoniumCell_C.webp",
  "encased_plutonium_cell": "Desc_PlutoniumCell_C.webp",
  "Desc_PlutoniumFuelRod_C": "Desc_PlutoniumFuelRod_C.webp",
  "plutonium_fuel_rod": "Desc_PlutoniumFuelRod_C.webp",
  "Desc_PlutoniumPellet_C": "Desc_PlutoniumPellet_C.webp",
  "plutonium_pellet": "Desc_PlutoniumPellet_C.webp",
  "Desc_PlutoniumWaste_C": "Desc_PlutoniumWaste_C.webp",
  "plutonium_waste": "Desc_PlutoniumWaste_C.webp",
  "Desc_PolymerResin_C": "Desc_PolymerResin_C.webp",
  "polymer_resin": "Desc_PolymerResin_C.webp",
  "Desc_PressureConversionCube_C": "Desc_PressureConversionCube_C.webp",
  "pressure_conversion_cube": "Desc_PressureConversionCube_C.webp",
  "Desc_QuantumEnergy_C": "Desc_QuantumEnergy_C.webp",
  "excited_photonic_matter": "Desc_QuantumEnergy_C.webp",
  "Desc_QuantumOscillator_C": "Desc_QuantumOscillator_C.webp",
  "superposition_oscillator": "Desc_QuantumOscillator_C.webp",
  "Desc_QuartzCrystal_C": "Desc_QuartzCrystal_C.webp",
  "quartz_crystal": "Desc_QuartzCrystal_C.webp",
  "Desc_RawQuartz_C": "Desc_RawQuartz_C.webp",
  "raw_quartz": "Desc_RawQuartz_C.webp",
  "Desc_Rebar_Explosive_C": "Desc_Rebar_Explosive_C.webp",
  "explosive_rebar": "Desc_Rebar_Explosive_C.webp",
  "Desc_Rebar_Spreadshot_C": "Desc_Rebar_Spreadshot_C.webp",
  "shatter_rebar": "Desc_Rebar_Spreadshot_C.webp",
  "Desc_Rebar_Stunshot_C": "Desc_Rebar_Stunshot_C.webp",
  "stun_rebar": "Desc_Rebar_Stunshot_C.webp",
  "Desc_RebarGunProjectile_C": "Desc_RebarGunProjectile_C.webp",
  "rebar_gun": "Desc_RebarGunProjectile_C.webp",
  "Desc_ResourceSinkCoupon_C": "Desc_ResourceSinkCoupon_C.webp",
  "ficsit_coupon": "Desc_ResourceSinkCoupon_C.webp",
  "Desc_RocketFuel_C": "Desc_RocketFuel_C.webp",
  "rocket_fuel": "Desc_RocketFuel_C.webp",
  "Desc_Rotor_C": "Desc_Rotor_C.webp",
  "rotor": "Desc_Rotor_C.webp",
  "Desc_Rubber_C": "Desc_Rubber_C.webp",
  "rubber": "Desc_Rubber_C.webp",
  "Desc_SAM_C": "Desc_SAM_C.webp",
  "sam": "Desc_SAM_C.webp",
  "Desc_SAMFluctuator_C": "Desc_SAMFluctuator_C.webp",
  "sam_fluctuator": "Desc_SAMFluctuator_C.webp",
  "Desc_SAMIngot_C": "Desc_SAMIngot_C.webp",
  "reanimated_sam": "Desc_SAMIngot_C.webp",
  "Desc_Shroom_C": "Desc_Shroom_C.webp",
  "bacon_agaric": "Desc_Shroom_C.webp",
  "Desc_Silica_C": "Desc_Silica_C.webp",
  "silica": "Desc_Silica_C.webp",
  "Desc_SingularityCell_C": "Desc_SingularityCell_C.webp",
  "singularity_cell": "Desc_SingularityCell_C.webp",
  "Desc_Snow_C": "Desc_Snow_C.webp",
  "ficsmas_actual_snow": "Desc_Snow_C.webp",
  "Desc_SnowballProjectile_C": "Desc_SnowballProjectile_C.webp",
  "snowball": "Desc_SnowballProjectile_C.webp",
  "Desc_SpaceElevatorPart_1_C": "Desc_SpaceElevatorPart_1_C.webp",
  "smart_plating": "Desc_SpaceElevatorPart_1_C.webp",
  "Desc_SpaceElevatorPart_10_C": "Desc_SpaceElevatorPart_10_C.webp",
  "biochemical_sculptor": "Desc_SpaceElevatorPart_10_C.webp",
  "Desc_SpaceElevatorPart_11_C": "Desc_SpaceElevatorPart_11_C.webp",
  "ballistic_warp_drive": "Desc_SpaceElevatorPart_11_C.webp",
  "Desc_SpaceElevatorPart_12_C": "Desc_SpaceElevatorPart_12_C.webp",
  "ai_expansion_server": "Desc_SpaceElevatorPart_12_C.webp",
  "Desc_SpaceElevatorPart_2_C": "Desc_SpaceElevatorPart_2_C.webp",
  "versatile_framework": "Desc_SpaceElevatorPart_2_C.webp",
  "Desc_SpaceElevatorPart_3_C": "Desc_SpaceElevatorPart_3_C.webp",
  "automated_wiring": "Desc_SpaceElevatorPart_3_C.webp",
  "Desc_SpaceElevatorPart_4_C": "Desc_SpaceElevatorPart_4_C.webp",
  "modular_engine": "Desc_SpaceElevatorPart_4_C.webp",
  "Desc_SpaceElevatorPart_5_C": "Desc_SpaceElevatorPart_5_C.webp",
  "adaptive_control_unit": "Desc_SpaceElevatorPart_5_C.webp",
  "Desc_SpaceElevatorPart_6_C": "Desc_SpaceElevatorPart_6_C.webp",
  "magnetic_field_generator": "Desc_SpaceElevatorPart_6_C.webp",
  "Desc_SpaceElevatorPart_7_C": "Desc_SpaceElevatorPart_7_C.webp",
  "assembly_director_system": "Desc_SpaceElevatorPart_7_C.webp",
  "Desc_SpaceElevatorPart_8_C": "Desc_SpaceElevatorPart_8_C.webp",
  "thermal_propulsion_rocket": "Desc_SpaceElevatorPart_8_C.webp",
  "Desc_SpaceElevatorPart_9_C": "Desc_SpaceElevatorPart_9_C.webp",
  "nuclear_pasta": "Desc_SpaceElevatorPart_9_C.webp",
  "Desc_SpikedRebar_C": "Desc_SpikedRebar_C.webp",
  "iron_rebar": "Desc_SpikedRebar_C.webp",
  "Desc_SpitterParts_C": "Desc_SpitterParts_C.webp",
  "spitter_remains": "Desc_SpitterParts_C.webp",
  "Desc_Stator_C": "Desc_Stator_C.webp",
  "stator": "Desc_Stator_C.webp",
  "Desc_SteelIngot_C": "Desc_SteelIngot_C.webp",
  "steel_ingot": "Desc_SteelIngot_C.webp",
  "Desc_SteelPipe_C": "Desc_SteelPipe_C.webp",
  "steel_pipe": "Desc_SteelPipe_C.webp",
  "Desc_SteelPlate_C": "Desc_SteelPlate_C.webp",
  "steel_beam": "Desc_SteelPlate_C.webp",
  "Desc_SteelPlateReinforced_C": "Desc_SteelPlateReinforced_C.webp",
  "encased_industrial_beam": "Desc_SteelPlateReinforced_C.webp",
  "Desc_StingerParts_C": "Desc_StingerParts_C.webp",
  "stinger_remains": "Desc_StingerParts_C.webp",
  "Desc_Stone_C": "Desc_Stone_C.webp",
  "limestone": "Desc_Stone_C.webp",
  "Desc_Sulfur_C": "Desc_Sulfur_C.webp",
  "sulfur": "Desc_Sulfur_C.webp",
  "Desc_SulfuricAcid_C": "Desc_SulfuricAcid_C.webp",
  "sulfuric_acid": "Desc_SulfuricAcid_C.webp",
  "Desc_TemporalProcessor_C": "Desc_TemporalProcessor_C.webp",
  "neural_quantum_processor": "Desc_TemporalProcessor_C.webp",
  "Desc_TimeCrystal_C": "Desc_TimeCrystal_C.webp",
  "time_crystal": "Desc_TimeCrystal_C.webp",
  "Desc_TurboFuel_C": "Desc_TurboFuel_C.webp",
  "packaged_turbofuel": "Desc_TurboFuel_C.webp",
  "Desc_UraniumCell_C": "Desc_UraniumCell_C.webp",
  "encased_uranium_cell": "Desc_UraniumCell_C.webp",
  "Desc_WAT1_C": "Desc_WAT1_C.webp",
  "somersloop": "Desc_WAT1_C.webp",
  "Desc_WAT2_C": "Desc_WAT2_C.webp",
  "mercer_sphere": "Desc_WAT2_C.webp",
  "Desc_Water_C": "Desc_Water_C.webp",
  "water": "Desc_Water_C.webp",
  "Desc_Wire_C": "Desc_Wire_C.webp",
  "wire": "Desc_Wire_C.webp",
  "Desc_Wood_C": "Desc_Wood_C.webp",
  "wood": "Desc_Wood_C.webp",
  "Desc_XmasBall1_C": "Desc_XmasBall1_C.webp",
  "red_ficsmas_ornament": "Desc_XmasBall1_C.webp",
  "Desc_XmasBall2_C": "Desc_XmasBall2_C.webp",
  "blue_ficsmas_ornament": "Desc_XmasBall2_C.webp",
  "Desc_XmasBall3_C": "Desc_XmasBall3_C.webp",
  "copper_ficsmas_ornament": "Desc_XmasBall3_C.webp",
  "Desc_XmasBall4_C": "Desc_XmasBall4_C.webp",
  "iron_ficsmas_ornament": "Desc_XmasBall4_C.webp",
  "Desc_XmasBallCluster_C": "Desc_XmasBallCluster_C.webp",
  "ficsmas_ornament_bundle": "Desc_XmasBallCluster_C.webp",
  "Desc_XmasBow_C": "Desc_XmasBow_C.webp",
  "ficsmas_bow": "Desc_XmasBow_C.webp",
  "Desc_XmasBranch_C": "Desc_XmasBranch_C.webp",
  "ficsmas_tree_branch": "Desc_XmasBranch_C.webp",
  "Desc_XmasDataCartridge1_C": "Desc_XmasDataCartridge1_C.webp",
  "ficsmas_data_cartridge_day_1": "Desc_XmasDataCartridge1_C.webp",
  "Desc_XmasDataCartridge2_C": "Desc_XmasDataCartridge2_C.webp",
  "ficsmas_data_cartridge_day_4": "Desc_XmasDataCartridge2_C.webp",
  "Desc_XmasDataCartridge3_C": "Desc_XmasDataCartridge3_C.webp",
  "ficsmas_data_cartridge_day_8": "Desc_XmasDataCartridge3_C.webp",
  "Desc_XmasDataCartridge4_C": "Desc_XmasDataCartridge4_C.webp",
  "ficsmas_data_cartridge_day_14": "Desc_XmasDataCartridge4_C.webp",
  "Desc_XmasStar_C": "Desc_XmasStar_C.webp",
  "ficsmas_wonder_star": "Desc_XmasStar_C.webp",
  "Desc_XmasWreath_C": "Desc_XmasWreath_C.webp",
  "ficsmas_wreath": "Desc_XmasWreath_C.webp"
};

export function stockPlayers(hass, config = {}) {
  return Object.values(hass.states || {}).filter(state =>
    state.entity_id?.startsWith("sensor.") &&
    Array.isArray(state.attributes?.stock_inventory) &&
    (!config.entity_prefix || state.entity_id.startsWith(config.entity_prefix)) &&
    (!config.device_id || hass.entities?.[state.entity_id]?.device_id === config.device_id)
  ).map(state => ({
    id: state.entity_id,
    name: state.attributes.stock_player || state.entity_id,
    online: state.attributes.stock_player_online,
    server: hass.entities?.[state.entity_id]?.device_id ||
      state.attributes.friendly_name?.match(/^Satisfactory\s*\([^)]*\)/i)?.[0] ||
      config.entity_prefix || "Satisfactory",
  }));
}

export function playerStockSummary(rows, players) {
  const inventory = rows.filter(row => row.source === "player");
  const known = inventory.every(row => Number.isFinite(Number(row.value)));
  const total = players.length && known ? inventory.reduce((sum, row) => sum + Number(row.value), 0) : undefined;
  const holders = players.map(player => ({
    ...player, value: inventory.find(row => row.id === player.id)?.value,
  })).filter(player => Number.isFinite(Number(player.value)) && Number(player.value) > 0);
  return { total, holders, known };
}

export function registerStockCard(sections) {
  const presets = Object.values(sections).flat().map(([key, name, suffix]) =>
    ({ key: slug(name), name, image: key, suffix }));
  let playerPopupId = 0;
  class StockCard extends HTMLElement {
    static getStubConfig() { return {}; }
    static getConfigElement() { return document.createElement("satisfactory-stock-editor"); }
    constructor() { super(); this.attachShadow({ mode: "open" }); }
    setConfig(config) {
      if (config.items != null && (!Array.isArray(config.items) || config.items.some(item => typeof item !== "string")))
        throw new Error("items must be a list of item names or class IDs");
      this.config = config;
      this.render();
    }
    set hass(hass) { this.currentHass = hass; this.render(); }
    getCardSize() { return Math.max(2, (this.config?.items?.length ?? 10) * 0.6); }
    render() {
      if (!this.currentHass || !this.config) return;
      const hass = this.currentHass;
      const records = stockRecords(hass, this.config);
      const players = stockPlayers(hass, this.config);
      const selected = this.config.items || presets.map(item => item.key);
      const deviceNames = [...new Set([...records, ...players].map(row => row.server))]
        .map(id => [id, hass.devices?.[id]?.name_by_user, hass.devices?.[id]?.name]);
      const signature = JSON.stringify([this.config, hass.language, records, players, deviceNames]);
      if (signature === this.renderSignature) return;
      this.renderSignature = signature;
      const root = this.shadowRoot;
      root.innerHTML = `<style>
        ha-card{display:block;padding:10px}
        h2{font-size:.95rem;margin:0 0 8px;text-align:center}
        h3{text-align:center;font-size:.75rem;margin:10px 0 6px;color:var(--secondary-text-color);overflow-wrap:anywhere}
        .scroll{max-width:100%;overflow-x:auto}
        table{border-collapse:separate;border-spacing:0;width:100%;font-size:.75rem;color:var(--primary-text-color)}
        th,td{padding:5px 7px;text-align:center;border-bottom:1px solid var(--divider-color);font-variant-numeric:tabular-nums}
        thead th{font-size:.7rem;font-weight:500;color:var(--secondary-text-color);min-width:52px;white-space:normal}
        tbody th{text-align:left;min-width:132px;font-weight:500}
        td{white-space:nowrap}
        .item{display:flex;align-items:center;gap:6px;white-space:nowrap}
        img,ha-icon{width:20px;height:20px;flex:0 0 20px;object-fit:contain;--mdc-icon-size:20px}
        .item-column{position:sticky;left:0;background:var(--ha-card-background,var(--card-background-color,#1e1e1e));z-index:1}
        .brand-logo{display:block;width:min(75%,260px);height:auto;max-height:64px;object-fit:contain;margin:2px auto 8px}
        .empty{font-size:.75rem;color:var(--secondary-text-color)}
        .missing{color:var(--disabled-text-color,#777);opacity:.65}
        .missing .player-total{text-decoration:none}
        .player-total{font:inherit;color:inherit;background:none;border:0;padding:3px 6px;cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px}
        .player-total:focus-visible{outline:2px solid var(--primary-color);border-radius:3px}
        .player-popup{position:fixed;inset:auto;margin:0;padding:10px;max-width:calc(100vw - 24px);box-sizing:border-box;
          border:1px solid var(--divider-color);border-radius:8px;background:var(--ha-card-background,var(--card-background-color,#1e1e1e));
          color:var(--primary-text-color);box-shadow:0 4px 18px #0006;font: .8rem/1.5 var(--paper-font-body1_-_font-family,Arial,sans-serif)}
        .player-popup strong{display:block;margin-bottom:5px}
        .holder{display:flex;justify-content:space-between;gap:20px}
        .holder span:first-child{overflow-wrap:anywhere}
        .holder span:last-child{font-variant-numeric:tabular-nums}
      </style><ha-card><img class="brand-logo" alt="Satisfactory"><h2></h2><div></div></ha-card>`;
      const logoUrl = new URL("./satisfactory-logo.png", import.meta.url);
      logoUrl.search = new URL(import.meta.url).search;
      root.querySelector(".brand-logo").src = logoUrl.href;
      root.querySelector("h2").textContent = this.config.title || "Stock Levels";
      const body = root.querySelector("ha-card > div");
      if (!selected.length) {
        body.textContent = "Choose items in the card configuration.";
        return;
      }
      const servers = new Set([...records, ...players].map(row => row.server));
      if (!servers.size) servers.add(this.config.device_id || "");
      for (const server of servers) {
        const readings = records.filter(row => row.server === server);
        const device = hass.devices?.[server];
        const heading = document.createElement("h3");
        heading.textContent = (device?.name_by_user || device?.name || server || "Satisfactory")
          .replace(/\s*\([^)]*:\d+\)\s*$/, "").trim() || "Satisfactory";
        const serverPlayers = players.filter(player => player.server === server)
          .sort((a, b) => a.name.localeCompare(b.name, hass.language, { sensitivity:"base", numeric:true }));
        const columns = [
          { name:"World Storage", source:"world" },
          { name:"Depot Storage", source:"depot" },
          { name:"Player Storage", source:"player" },
        ];
        const matches = row => selected.some(item => row.key === item || row.slug === slug(item));
        const containers = new Map();
        for (const row of readings.filter(row => row.source === "storage" && matches(row)))
          containers.set(row.locationId, row.location);
        for (const [id, name] of [...containers].sort((a,b) => a[1].localeCompare(b[1])))
          columns.push({ name, source:"storage", id });
        if (readings.some(row => row.source === "crash" && matches(row)))
          columns.push({ name:"Crash Sites", source:"crash" });
        const scroll = document.createElement("div");
        scroll.className = "scroll";
        scroll.setAttribute("role", "region");
        scroll.setAttribute("aria-label", heading.textContent + " stock");
        scroll.tabIndex = 0;
        const table = document.createElement("table");
        const thead = document.createElement("thead"), headerRow = document.createElement("tr");
        const itemHeader = document.createElement("th");
        itemHeader.textContent = "Item"; itemHeader.scope = "col"; itemHeader.className = "item-column";
        headerRow.append(itemHeader);
        for (const column of columns) {
          const cell = document.createElement("th");
          cell.scope = "col"; cell.textContent = column.name;
          if (column.title) cell.title = column.title;
          headerRow.append(cell);
        }
        thead.append(headerRow);
        const tbody = document.createElement("tbody");
        for (const selection of selected) {
          const rows = readings.filter(row => row.key === selection || row.slug === slug(selection));
          const preset = presets.find(item => item.key === slug(selection) || item.name === selection);
          const row = document.createElement("tr"), itemCell = document.createElement("th");
          itemCell.scope = "row"; itemCell.className = "item-column";
          const item = document.createElement("span"); item.className = "item";
          const image = stockImages[rows[0]?.key] || stockImages[rows[0]?.slug] || stockImages[slug(selection)];
          if (image || preset) {
            const icon = document.createElement("img");
            const path = image ? "./stock/items/" + image :
              `./stock/${preset.image}.${preset.image === "drop-pod" ? "jpeg" : "webp"}`;
            const url = new URL(path, import.meta.url);
            url.search = new URL(import.meta.url).search;
            icon.src = url.href; icon.alt = ""; icon.loading = "lazy";
            item.append(icon);
          } else {
            const icon = document.createElement("ha-icon");
            icon.setAttribute("icon", "mdi:package-variant"); item.append(icon);
          }
          const label = document.createElement("span");
          label.textContent = rows[0]?.name || preset?.name || selection;
          item.append(label); itemCell.append(item); row.append(itemCell);
          for (const column of columns) {
            const reading = rows.find(value => value.source === column.source &&
              (column.source === "player" ? value.id === column.id :
                column.source === "storage" ? value.locationId === column.id : true));
            const cell = document.createElement("td");
            if (column.source === "player") {
              const summary = playerStockSummary(rows, serverPlayers);
              const button = document.createElement("button");
              button.type = "button"; button.className = "player-total";
              button.textContent = summary.total === 0 ? "-" : amount(hass, summary.total);
              button.setAttribute("aria-label", label.textContent + " player storage: " + button.textContent);
              button.setAttribute("aria-haspopup", "dialog");
              button.setAttribute("aria-expanded", "false");
              const popup = document.createElement("div");
              popup.className = "player-popup"; popup.popover = "auto";
              popup.id = "satisfactory-player-stock-" + (++playerPopupId);
              button.setAttribute("aria-controls", popup.id);
              popup.setAttribute("role", "dialog");
              popup.setAttribute("aria-label", label.textContent + " player storage");
              const title = document.createElement("strong");
              title.textContent = label.textContent; popup.append(title);
              for (const player of summary.holders) {
                const holder = document.createElement("div"); holder.className = "holder";
                const name = document.createElement("span"), count = document.createElement("span");
                name.textContent = player.name + (player.online === false ? " (offline)" : "");
                count.textContent = amount(hass, player.value);
                holder.append(name, count); popup.append(holder);
              }
              if (!summary.holders.length) {
                const empty = document.createElement("div");
                empty.textContent = !serverPlayers.length ? "No monitored player inventories." :
                  summary.known ? "No reported player stock." : "Player inventory unavailable.";
                popup.append(empty);
              } else if (!summary.known) {
                const warning = document.createElement("div");
                warning.textContent = "Some inventory amounts are unavailable."; popup.append(warning);
              }
              let pinned = false, closeTimer;
              const hide = () => {
                clearTimeout(closeTimer);
                if (popup.matches(":popover-open")) popup.hidePopover();
                pinned = false; button.setAttribute("aria-expanded", "false");
              };
              const show = () => {
                clearTimeout(closeTimer);
                if (!popup.isConnected) return;
                if (!popup.matches(":popover-open")) popup.showPopover();
                button.setAttribute("aria-expanded", "true");
                const anchor = button.getBoundingClientRect(), box = popup.getBoundingClientRect();
                popup.style.left = Math.max(8, Math.min(anchor.left, window.innerWidth - box.width - 8)) + "px";
                popup.style.top = Math.max(8, anchor.bottom + box.height + 6 <= window.innerHeight - 8 ?
                  anchor.bottom + 6 : anchor.top - box.height - 6) + "px";
              };
              const leave = () => { if (!pinned) closeTimer = setTimeout(hide, 120); };
              button.addEventListener("pointerenter", show);
              button.addEventListener("pointerleave", leave);
              popup.addEventListener("pointerenter", show);
              popup.addEventListener("pointerleave", leave);
              button.addEventListener("focus", show);
              button.addEventListener("blur", () => { if (!pinned) hide(); });
              button.addEventListener("click", () => {
                if (pinned && popup.matches(":popover-open")) hide();
                else { pinned = true; show(); }
              });
              popup.addEventListener("toggle", event => {
                if (event.newState === "closed") {
                  pinned = false; button.setAttribute("aria-expanded", "false");
                }
              });
              cell.append(button); root.append(popup);
            } else cell.textContent = amount(hass, reading?.value);
            if (column.source === "depot" && reading?.capacity != null)
              cell.title = "Capacity " + amount(hass, reading.capacity);
            if (cell.textContent.trim() === "-") cell.classList.add("missing");
            row.append(cell);
          }
          tbody.append(row);
        }
        table.append(thead, tbody); scroll.append(table); body.append(heading, scroll);
      }
    }
  }
  class StockEditor extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: "open" }); }
    setConfig(config) { this.config = config; this.render(); }
    set hass(hass) { this.currentHass = hass; this.render(); }
    save(change) {
      this.config = { ...this.config, ...change };
      this.dispatchEvent(new CustomEvent("config-changed", {
        detail: { config: this.config }, bubbles: true, composed: true,
      }));
      this.render();
    }
    render() {
      if (!this.config || !this.currentHass) return;
      const signature = JSON.stringify([this.config, stockRecords(this.currentHass)]);
      if (signature === this.signature) return;
      this.signature = signature;
      const root = this.shadowRoot;
      root.innerHTML = `<style>label{display:block;margin:10px 0}select,input{max-width:100%}p{font-size:.85rem;color:var(--secondary-text-color)}</style><label>Server <select></select></label><p>Choose items to show their monitored world, depot, container, and player stock. Enable inventory endpoints and select players in the integration first.</p><div></div>`;
      const servers = root.querySelector("select");
      servers.add(new Option("All servers", ""));
      const all = stockRecords(this.currentHass, {});
      for (const id of new Set(all.map(row => row.server))) {
        if (!this.currentHass.devices?.[id]) continue;
        const device = this.currentHass.devices[id];
        servers.add(new Option(device.name_by_user || device.name || id, id));
      }
      servers.value = this.config.device_id || "";
      servers.addEventListener("change", () => this.save({ device_id: servers.value }));
      const rows = stockRecords(this.currentHass, this.config);
      const choices = new Map(presets.map(item => [item.key, item.name]));
      for (const row of rows) choices.set(row.slug, row.name);
      const selected = this.config.items || presets.map(item => item.key);
      for (const item of selected) if (!choices.has(item) && !rows.some(row => row.key === item)) choices.set(item, item);
      const output = root.querySelector("div");
      for (const [key, name] of [...choices].sort((a,b) => a[1].localeCompare(b[1]))) {
        const aliases = rows.filter(row => row.slug === key).map(row => row.key);
        const label = document.createElement("label"), box = document.createElement("input");
        box.type = "checkbox"; box.checked = selected.includes(key) || aliases.some(id => selected.includes(id));
        box.addEventListener("change", () => this.save({
          items: box.checked ? [...selected, key] : selected.filter(id => id !== key && !aliases.includes(id)),
        }));
        label.append(box, document.createTextNode(name)); output.append(label);
      }
    }
  }
  if (!customElements.get("satisfactory-stock-card")) {
    customElements.define("satisfactory-stock-card", StockCard);
    customElements.define("satisfactory-stock-editor", StockEditor);
    (window.customCards ||= []).push({
      type:"satisfactory-stock-card", name:"Satisfactory Stock Locations",
      description:"Choose items and see their world, Dimensional Depot, monitored container, and player inventory stock.", preview:true,
    });
  }
}
