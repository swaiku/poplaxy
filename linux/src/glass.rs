//! « Liquid glass » sur la vidéo : flou, réfraction sur les bords et reflet, dessinés par la carte graphique.
//! La page ne peut pas flouter la vidéo elle-même, puisque mpv la dessine derrière elle.

use glow::HasContext;
use serde_json::Value;

const VERTEX: &str = "#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }";

const FRAGMENT: &str = "#version 300 es
precision highp float;
uniform sampler2D video;
uniform vec2 size;    // de la fenêtre, en pixels
uniform vec4 box;     // x, y du coin bas gauche, largeur, hauteur
uniform float radius;
uniform float scale;  // pixels par unité d'interface
uniform float alpha;
out vec4 color;

float edge(vec2 p) { // distance au bord, négative à l'intérieur
  vec2 q = abs(p) - box.zw * 0.5 + radius;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

void main() {
  vec2 p = gl_FragCoord.xy - box.xy - box.zw * 0.5;
  float d = edge(p);
  if (d > 1.0) discard;
  vec2 normal = normalize(vec2(edge(p + vec2(1, 0)) - edge(p - vec2(1, 0)), edge(p + vec2(0, 1)) - edge(p - vec2(0, 1))) + 1e-5);

  // Le bord courbe du verre renvoie l'image prise plus à l'intérieur.
  float bend = pow(clamp(1.0 + d / (16.0 * scale), 0.0, 1.0), 2.5);
  vec2 at = gl_FragCoord.xy - normal * bend * 34.0 * scale;

  vec3 sum = vec3(0.0);
  float weight = 0.0;
  float level = log2(5.0 * scale);
  for (int i = 0; i < 20; i++) { // spirale dorée dans une version déjà réduite de l'image
    float r = sqrt((float(i) + 0.5) / 20.0);
    float a = float(i) * 2.39996;
    float w = 1.0 - r * 0.7;
    sum += textureLod(video, (at + vec2(cos(a), sin(a)) * r * 15.0 * scale) / size, level).rgb * w;
    weight += w;
  }
  vec3 glass = sum / weight;
  glass = mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, 1.5);
  glass = mix(glass, vec3(0.06, 0.06, 0.075), 0.42) + 0.035; // assombri pour que les icônes blanches restent lisibles

  float rim = smoothstep(-1.6 * scale, -0.3 * scale, d);
  float light = dot(normal, normalize(vec2(-0.45, 0.9)));
  glass += rim * (0.12 + 0.5 * max(light, 0.0) + 0.22 * max(-light, 0.0));

  float cover = smoothstep(0.6, -0.6, d) * alpha;
  color = vec4(clamp(glass, 0.0, 1.0) * cover, cover);
}";

struct Pane {
    rect: [f32; 5], // x, y, largeur, hauteur, rayon, en unités d'interface
    alpha: f32,
    target: f32,
}

#[derive(Default)]
pub struct Panes(Vec<Pane>);

impl Panes {
    /// Remplace les vitres affichées ; celles qui apparaissent ou disparaissent le font en fondu.
    pub fn set(&mut self, list: &Value) {
        let rects: Vec<[f32; 5]> = list.as_array().into_iter().flatten().map(|r| ["x", "y", "w", "h", "r"].map(|k| r[k].as_f64().unwrap_or(0.0) as f32)).collect();
        for pane in &mut self.0 {
            pane.target = 0.0;
        }
        for rect in rects {
            // Même coin haut gauche ou bas droit : c'est la même vitre, éventuellement redimensionnée.
            let near = |a: f32, b: f32| (a - b).abs() < 2.0;
            let same = |p: &&mut Pane| {
                let q = p.rect;
                p.target == 0.0 && (near(q[0], rect[0]) && near(q[1], rect[1]) || near(q[0] + q[2], rect[0] + rect[2]) && near(q[1] + q[3], rect[1] + rect[3]))
            };
            match self.0.iter_mut().find(same) {
                Some(pane) => (pane.rect, pane.target) = (rect, 1.0),
                None => self.0.push(Pane { rect, alpha: 0.0, target: 1.0 }),
            }
        }
    }

    /// Avance les fondus de `seconds`. Vrai tant qu'il reste du mouvement.
    pub fn step(&mut self, seconds: f32) -> bool {
        let by = seconds / 0.22;
        for p in &mut self.0 {
            p.alpha += (p.target - p.alpha).clamp(-by, by);
        }
        self.0.retain(|p| p.alpha > 0.0 || p.target > 0.0);
        self.0.iter().any(|p| p.alpha != p.target)
    }

    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }
}

pub struct Glass {
    gl: glow::Context,
    program: glow::Program,
    vertices: glow::VertexArray,
    frame: Option<(glow::Framebuffer, glow::Texture, i32, i32)>,
}

impl Glass {
    /// À appeler avec le contexte OpenGL actif.
    pub fn new(gl: glow::Context) -> Result<Self, String> {
        unsafe {
            let program = gl.create_program()?;
            for (kind, source) in [(glow::VERTEX_SHADER, VERTEX), (glow::FRAGMENT_SHADER, FRAGMENT)] {
                let shader = gl.create_shader(kind)?;
                gl.shader_source(shader, source);
                gl.compile_shader(shader);
                if !gl.get_shader_compile_status(shader) {
                    return Err(gl.get_shader_info_log(shader));
                }
                gl.attach_shader(program, shader);
                gl.delete_shader(shader);
            }
            gl.link_program(program);
            if !gl.get_program_link_status(program) {
                return Err(gl.get_program_info_log(program));
            }
            let vertices = gl.create_vertex_array()?;
            Ok(Glass { gl, program, vertices, frame: None })
        }
    }

    /// Image intermédiaire où mpv dessine, pour pouvoir la relire sous les vitres.
    fn frame(&mut self, w: i32, h: i32) -> Option<(glow::Framebuffer, glow::Texture)> {
        if let Some((fbo, texture, fw, fh)) = self.frame {
            if (fw, fh) == (w, h) {
                return Some((fbo, texture));
            }
            unsafe {
                self.gl.delete_framebuffer(fbo);
                self.gl.delete_texture(texture);
            }
            self.frame = None;
        }
        let gl = &self.gl;
        unsafe {
            let texture = gl.create_texture().ok()?;
            gl.bind_texture(glow::TEXTURE_2D, Some(texture));
            gl.tex_storage_2d(glow::TEXTURE_2D, w.max(h).ilog2() as i32 + 1, glow::RGBA8, w, h);
            gl.tex_parameter_i32(glow::TEXTURE_2D, glow::TEXTURE_MIN_FILTER, glow::LINEAR_MIPMAP_LINEAR as i32);
            gl.tex_parameter_i32(glow::TEXTURE_2D, glow::TEXTURE_WRAP_S, glow::MIRRORED_REPEAT as i32);
            gl.tex_parameter_i32(glow::TEXTURE_2D, glow::TEXTURE_WRAP_T, glow::MIRRORED_REPEAT as i32);
            let fbo = gl.create_framebuffer().ok()?;
            gl.bind_framebuffer(glow::FRAMEBUFFER, Some(fbo));
            gl.framebuffer_texture_2d(glow::FRAMEBUFFER, glow::COLOR_ATTACHMENT0, glow::TEXTURE_2D, Some(texture), 0);
            self.frame = Some((fbo, texture, w, h));
            Some((fbo, texture))
        }
    }

    /// `draw_video` dessine l'image dans le framebuffer reçu ; les vitres sont ensuite posées dessus dans `target`.
    pub fn draw(&mut self, panes: &Panes, target: i32, w: i32, h: i32, scale: f32, draw_video: impl Fn(i32)) {
        let Some((fbo, texture)) = self.frame(w, h) else { return draw_video(target) };
        draw_video(fbo.0.get() as i32);
        let gl = &self.gl;
        let target = std::num::NonZeroU32::new(target as u32).map(glow::NativeFramebuffer);
        unsafe {
            gl.disable(glow::SCISSOR_TEST);
            gl.disable(glow::DEPTH_TEST);
            gl.disable(glow::CULL_FACE);
            gl.bind_framebuffer(glow::READ_FRAMEBUFFER, Some(fbo));
            gl.bind_framebuffer(glow::DRAW_FRAMEBUFFER, target);
            gl.blit_framebuffer(0, 0, w, h, 0, 0, w, h, glow::COLOR_BUFFER_BIT, glow::NEAREST);

            gl.bind_framebuffer(glow::FRAMEBUFFER, target);
            gl.viewport(0, 0, w, h);
            gl.active_texture(glow::TEXTURE0);
            gl.bind_texture(glow::TEXTURE_2D, Some(texture));
            gl.bind_sampler(0, None);
            gl.generate_mipmap(glow::TEXTURE_2D);
            gl.enable(glow::BLEND);
            gl.blend_equation(glow::FUNC_ADD);
            gl.blend_func(glow::ONE, glow::ONE_MINUS_SRC_ALPHA);
            gl.use_program(Some(self.program));
            gl.bind_vertex_array(Some(self.vertices));
            let at = |name| gl.get_uniform_location(self.program, name);
            gl.uniform_1_i32(at("video").as_ref(), 0);
            gl.uniform_2_f32(at("size").as_ref(), w as f32, h as f32);
            gl.uniform_1_f32(at("scale").as_ref(), scale);
            gl.enable(glow::SCISSOR_TEST); // chaque vitre ne calcule que ses propres pixels
            for pane in &panes.0 {
                let [x, y, pw, ph, r] = pane.rect.map(|v| v * scale);
                let bottom = h as f32 - y - ph; // OpenGL compte depuis le bas
                gl.scissor(x as i32 - 1, bottom as i32 - 1, pw as i32 + 3, ph as i32 + 3);
                gl.uniform_4_f32(at("box").as_ref(), x, bottom, pw, ph);
                gl.uniform_1_f32(at("radius").as_ref(), r);
                gl.uniform_1_f32(at("alpha").as_ref(), pane.alpha);
                gl.draw_arrays(glow::TRIANGLES, 0, 3);
            }
            gl.disable(glow::SCISSOR_TEST);
            gl.disable(glow::BLEND);
            gl.bind_vertex_array(None);
            gl.use_program(None);
            gl.bind_texture(glow::TEXTURE_2D, None);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn les_vitres_apparaissent_et_disparaissent_en_fondu() {
        let mut panes = Panes::default();
        panes.set(&json!([{ "x": 10, "y": 20, "w": 100, "h": 40, "r": 20 }]));
        assert!(panes.step(0.05));
        assert!(!panes.step(1.0));
        panes.set(&json!([{ "x": 10, "y": 20, "w": 140, "h": 40, "r": 20 }])); // redimensionnée, pas recréée
        assert!(!panes.step(0.01));
        assert_eq!(panes.0.len(), 1);
        panes.set(&json!([]));
        assert!(panes.step(0.05));
        panes.step(1.0);
        assert!(panes.is_empty());
    }
}
