-- Zyvo Studio Kit: THE PREVIEW (ModuleScript game.ServerStorage.ZyvoPreview, edit-time only; never runs in Play).
-- preview(K, F) puts the scene in the state of shot K at fraction F of it (who is shown or hidden then) and sets the
-- lens; restore() puts every part back and gives the user their editor camera. Used for the contact sheet
-- (reference/recording.md): preview, then screen_capture from the spot, one shot at a time, then restore.
-- Visibility is the same rule as runtime/ZyvoActions: a part shows only while NOTHING it belongs to is hidden (each
-- named thing keeps its own latest show/hide), so showing a whole statue never un-hides a plate that starts hidden.
-- Floating labels (BillboardGuis) are drawn upright here, as the final video shows them (the Play run turns them
-- with the camera roll: runtime/ZyvoCamera).
-- P.plan() lists the start and end stills, reusing a capture only when the viewpoint, lens and visibility match.
-- P.clean() clears Studio's selection so captures have no gizmos.
-- Install: multi_edit, file_path game.ServerStorage.ZyvoPreview, className ModuleScript, the full text of this file.
local story = workspace.ZyvoStory
local ShotCamera = require(game.ReplicatedStorage.ZyvoShotCamera)
local P = {}
function P.clean()
	pcall(function() game:GetService("Selection"):Set({}) end)
end
function P.restore()
	P.clean()
	for _, p in ipairs(story:GetDescendants()) do
		if (p:IsA("BasePart") or p:IsA("Decal")) and p:GetAttribute("ZyEditT") ~= nil then p.Transparency = p:GetAttribute("ZyEditT"); p:SetAttribute("ZyEditT", nil) end
		if p:IsA("LayerCollector") and p:GetAttribute("ZyEditE") ~= nil then p.Enabled = p:GetAttribute("ZyEditE"); p:SetAttribute("ZyEditE", nil) end
	end
	local cam = workspace.CurrentCamera
	cam.CameraType = Enum.CameraType.Fixed; cam.CameraSubject = nil; cam.FieldOfView = 70
end
local function find(n) return n and (story.Cast:FindFirstChild(n) or story:FindFirstChild(n, true)) end
local function hiddenBy(inst, hidden)
	while inst and inst ~= story do
		if hidden[inst] then return true end
		inst = inst.Parent
	end
	return false
end
-- one part / decal / gui: its own edit look, unless something it belongs to is hidden
local function apply(d, hidden)
	if d:IsA("BasePart") or d:IsA("Decal") then
		if d:GetAttribute("ZyEditT") == nil then d:SetAttribute("ZyEditT", d.Transparency) end
		d.Transparency = hiddenBy(d, hidden) and 1 or d:GetAttribute("ZyEditT")
	elseif d:IsA("SurfaceGui") or d:IsA("BillboardGui") then
		-- a gui on a hidden part (or itself hidden) draws nothing
		if d:GetAttribute("ZyEditE") == nil then d:SetAttribute("ZyEditE", d.Enabled) end
		local base = d.Adornee or d.Parent
		d.Enabled = d:GetAttribute("ZyEditE") and not hiddenBy(d, hidden) and not (base and base:IsA("BasePart") and hiddenBy(base, hidden))
	end
end
local function load()
	local m = game.ReplicatedStorage.ZyvoShots:Clone(); m.Parent = game.ServerStorage
	local data = require(m); m:Destroy()
	return data
end
-- each named thing's state at tNow: startHidden, then every show / hide up to tNow in time order (walk, face and
-- jump have no `what` and change nobody's visibility)
local function stateAt(data, tNow)
	local hidden, touched = {}, {}
	for _, n in ipairs(data.startHidden or {}) do local i = find(n); if i then hidden[i] = true; touched[i] = true end end
	local evs = {}
	for _, s in ipairs(data.shots) do
		for _, a in ipairs(s.actions or {}) do
			local d = a["do"]
			if (d == "show" or d == "hide") and a.what and s.t0 + (a.at or 0) <= tNow then table.insert(evs, { s.t0 + (a.at or 0), a.what, d == "show", #evs + 1 }) end
		end
	end
	table.sort(evs, function(x, y) return x[1] < y[1] or (x[1] == y[1] and x[4] < y[4]) end)
	for _, e in ipairs(evs) do local i = find(e[2]); if i then hidden[i] = (not e[3]) or nil; touched[i] = true end end
	return hidden, touched
end
local function shotTime(shot, fraction)
	-- An end still is the outgoing cut, before the next cut's opening actions.
	return math.min(shot.t0 + (shot.t1 - shot.t0) * fraction, shot.t1 - math.min(0.0001, (shot.t1 - shot.t0) / 2))
end
function P.preview(K, F)
	local data = load()
	local shot, fraction = data.shots[K], math.clamp(F or 0.5, 0, 1)
	if not shot then return nil, "Unknown shot " .. tostring(K) end
	local p, target, fov = ShotCamera.view(story.Spots, shot, fraction)
	if not p then return nil, "Missing camera spot for shot " .. K end
	P.restore()
	local tNow = shotTime(shot, fraction)
	local hidden, touched = stateAt(data, tNow)
	for i in pairs(touched) do
		apply(i, hidden)
		for _, d in ipairs(i:GetDescendants()) do apply(d, hidden) end
	end
	workspace.CurrentCamera.FieldOfView = fov
	return { position = p, target = target, fov = fov }
end

-- ONLY is an optional list of shot indices to reshoot. Capture entries are in story order.
function P.plan(ONLY)
	local data = load()
	local want
	if ONLY then want = {}; for _, k in ipairs(ONLY) do want[k] = true end end
	local setups, out, reuse = {}, {}, {}
	for k, shot in ipairs(data.shots) do
		if not want or want[k] then
			for _, fraction in ipairs({ 0, 1 }) do
				local id = k .. (fraction == 0 and "-start" or "-end")
				local p, target, fov = ShotCamera.view(story.Spots, shot, fraction)
				if not p then return "Missing camera spot for shot " .. k end
				local hidden = stateAt(data, shotTime(shot, fraction))
				local names = {}
				for i in pairs(hidden) do table.insert(names, i:GetFullName()) end
				table.sort(names)
				local key = tostring(p) .. "|" .. tostring(target) .. "|" .. fov .. "|" .. table.concat(names, "\0")
				if setups[key] then
					table.insert(reuse, id .. "=" .. setups[key])
				else
					setups[key] = id
					table.insert(out, string.format("CAP %s preview(%d, %d) [%.4f, %.4f, %.4f] -> [%.4f, %.4f, %.4f] fov=%.4f", id, k, fraction, p.X, p.Y, p.Z, target.X, target.Y, target.Z, fov))
				end
			end
		end
	end
	local count = #out
	table.insert(out, "REUSE " .. (#reuse > 0 and table.concat(reuse, " ") or "none"))
	return string.format("%d captures for %d start/end frames\n", count, count + #reuse) .. table.concat(out, "\n")
end
return P
