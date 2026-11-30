-- Shared edit and Play camera positions and vertical field of view.
local Camera = {}
local function fovOf(lens) return math.deg(2 * math.atan(12 / math.max(8, lens))) end -- 24 mm sensor height
local function ease(a) a = math.clamp(a, 0, 1); return a * a * (3 - 2 * a) end
local function spot(spots, name)
	local p = spots:FindFirstChild(name or "")
	if not p then return nil end
	return p.Position, p:GetAttribute("Target") or (p.Position + p.CFrame.LookVector * 10), p:GetAttribute("Lens") or 35
end
function Camera.view(spots, shot, a, focus)
	local pos, target, lens = spot(spots, shot.spot)
	if not pos then return nil end
	a = math.clamp(a, 0, 1)
	lens = shot.lens or lens
	local fov = fovOf(lens)
	if shot.spotEnd then
		local p2, t2, l2 = spot(spots, shot.spotEnd)
		if p2 then
			local e = ease(a)
			pos, target = pos:Lerp(p2, e), target:Lerp(t2, e)
			fov += (fovOf(shot.lensEnd or l2) - fov) * e
		end
	end
	local look = target - pos
	local d = math.max(0.5, look.Magnitude)
	local dir = look.Unit
	local m = shot.move or "static"
	local dof = false
	if m == "push_slow" then
		pos += dir * (d * 0.15 * ease(a))
	elseif m == "push_fast" then
		pos += dir * (d * 0.3 * ease(a / 0.35))
	elseif m == "pull_slow" then
		pos -= dir * (d * 0.22 * ease(a))
	elseif m == "orbit" then
		pos = target + CFrame.Angles(0, math.rad(20) * (a - 0.5), 0):VectorToWorldSpace(pos - target)
	elseif m == "track" then
		local right = dir:Cross(Vector3.yAxis)
		if right.Magnitude > 0.01 then right = right.Unit; pos += right * (4 * (a - 0.5)); target += right * (4 * (a - 0.5)) end
	elseif m == "whip" then
		local k = ease(a / 0.2)
		target = pos + CFrame.Angles(0, math.rad(30) * (1 - k), 0):VectorToWorldSpace(target - pos)
	elseif m == "crash" then
		fov = fovOf(lens * (1 + 0.6 * ease(a / 0.25)))
	elseif m == "dolly_zoom" then
		-- in while the lens widens: the subject keeps its size, the world behind it stretches
		local nd = d * (1 - 0.35 * ease(a))
		pos = target - dir * nd
		fov = math.deg(2 * math.atan(math.tan(math.rad(fov / 2)) * d / nd))
	elseif m == "rack_focus" then
		dof = true
		if focus then
			focus.FocusDistance = d * (0.35 + 0.65 * ease(a))
			focus.InFocusRadius = math.max(2, d * 0.15)
			focus.NearIntensity, focus.FarIntensity = 0.7, 0.6
		end
	elseif m == "handheld" then
		local t = shot.t0 + (shot.t1 - shot.t0) * a
		pos += Vector3.new(math.noise(t * 1.3, 0.1, 0), math.noise(0.2, t * 1.1, 0), 0) * 0.25
	end
	if focus then focus.Enabled = dof end
	return pos, target, math.clamp(fov, 5, 110)
end

Camera.fovOf = fovOf
return Camera
