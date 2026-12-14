import { PresetDefinition } from '../types/editor';

type PresetSeed = [
  id: string,
  name: string,
  category: PresetDefinition['category'],
  description: string,
  parameters: PresetDefinition['parameters'],
  tags?: string[]
];

const SEEDS: PresetSeed[] = [
  // A. PORTRAIT PRESETS (12)
  ['portrait-natural', 'Natural Portrait', 'Portrait', 'Clean balanced skin tones with gentle highlight roll-off.', { exposure: 4, contrast: 5, highlights: -12, shadows: 14, vibrance: 10, clarity: 4, sharpen: 10 }],
  ['portrait-pro', 'Professional Portrait', 'Portrait', 'Crisp studio separation with refined midtone contrast.', { exposure: 5, contrast: 12, highlights: -16, shadows: 16, temperature: 3, vibrance: 12, clarity: 8, sharpen: 16 }],
  ['portrait-studio', 'Studio Portrait', 'Portrait', 'Neutral high-clarity studio grade for editorial headshots.', { contrast: 14, highlights: -14, shadows: 10, whites: 8, blacks: -6, vibrance: 8, clarity: 10, sharpen: 18 }],
  ['portrait-soft-skin', 'Soft Skin Tone', 'Portrait', 'Flattering luminous warmth with smooth midtone transitions.', { exposure: 6, highlights: -18, shadows: 18, temperature: 6, tint: 4, clarity: -8, denoise: 16, creative: { blur: 0, blurType: 'gaussian', glow: 12, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 0 } }],
  ['portrait-warm', 'Warm Portrait', 'Portrait', 'Amber-kissed portrait tones ideal for indoor window light.', { exposure: 4, contrast: 6, shadows: 12, temperature: 16, vibrance: 12, splitToning: { shadowHue: 35, shadowSaturation: 10, highlightHue: 42, highlightSaturation: 18, balance: 10 } }],
  ['portrait-cool', 'Cool Portrait', 'Portrait', 'Crisp Scandinavian cool balance with clean skin clarity.', { contrast: 8, highlights: -10, shadows: 12, temperature: -14, tint: -2, vibrance: 8, clarity: 6 }],
  ['portrait-bright', 'Bright Portrait', 'Portrait', 'Airy high-key lift for bright natural daylight portraits.', { exposure: 14, brightness: 6, contrast: -4, highlights: -18, shadows: 24, whites: 12, vibrance: 10 }],
  ['portrait-moody', 'Moody Portrait', 'Portrait', 'Deep expressive shadows and subdued atmospheric color.', { exposure: -6, contrast: 16, highlights: -22, shadows: -12, blacks: -10, saturation: -18, clarity: 12, vignette: 24 }],
  ['portrait-outdoor', 'Outdoor Portrait', 'Portrait', 'Balanced foliage and skin harmony under open sky light.', { exposure: 4, contrast: 8, highlights: -16, shadows: 18, temperature: 5, vibrance: 16, sharpen: 12 }],
  ['portrait-golden-hour', 'Golden Hour Portrait', 'Portrait', 'Rich sunset warmth with glowing highlight bloom.', { exposure: 6, highlights: -12, shadows: 16, temperature: 22, vibrance: 14, splitToning: { shadowHue: 28, shadowSaturation: 14, highlightHue: 42, highlightSaturation: 28, balance: 12 }, vignette: 10 }],
  ['portrait-fashion', 'Fashion Portrait', 'Portrait', 'Editorial contrast with sculpted highlights and cool shadows.', { contrast: 18, highlights: -14, shadows: 6, blacks: -12, saturation: -8, clarity: 14, sharpen: 18, splitToning: { shadowHue: 215, shadowSaturation: 16, highlightHue: 38, highlightSaturation: 12, balance: 0 } }],
  ['portrait-classic', 'Classic Portrait', 'Portrait', 'Timeless balanced tone curve with gentle vignette framing.', { contrast: 10, highlights: -10, shadows: 12, temperature: 4, vibrance: 8, vignette: 16, sharpen: 12 }],

  // B. CINEMATIC PRESETS (10)
  ['cinema-hollywood', 'Hollywood Cinematic', 'Cinematic', 'Theatrical contrast curve with warm skin and deep shadows.', { contrast: 18, highlights: -18, shadows: -6, blacks: -8, temperature: 6, saturation: -10, clarity: 12, splitToning: { shadowHue: 202, shadowSaturation: 24, highlightHue: 38, highlightSaturation: 22, balance: -4 }, vignette: 22 }],
  ['cinema-teal-orange', 'Teal & Orange', 'Cinematic', 'Signature blockbuster cool shadows paired with amber highlights.', { contrast: 16, highlights: -14, shadows: 6, temperature: 4, vibrance: 18, splitToning: { shadowHue: 192, shadowSaturation: 42, highlightHue: 34, highlightSaturation: 36, balance: 0 }, vignette: 18 }],
  ['cinema-moody', 'Moody Cinema', 'Cinematic', 'Low-key atmospheric grade with faded blacks and cool midtones.', { exposure: -8, contrast: 14, highlights: -24, shadows: -8, fade: 14, temperature: -10, saturation: -22, vignette: 28 }],
  ['cinema-dark-drama', 'Dark Drama', 'Cinematic', 'Intense chiaroscuro contrast with deep charcoal blacks.', { exposure: -10, contrast: 24, highlights: -18, shadows: -18, blacks: -16, saturation: -24, clarity: 18, vignette: 32 }],
  ['cinema-filmic', 'Filmic Contrast', 'Cinematic', 'Smooth 35mm theatrical S-curve with subtle grain texture.', { contrast: 14, highlights: -16, shadows: 10, fade: 10, curveShadows: -8, curveHighlights: 8, grain: 14, vibrance: 6 }],
  ['cinema-warm', 'Warm Cinema', 'Cinematic', 'Golden tungsten cinema atmosphere with gentle amber shadows.', { contrast: 12, highlights: -12, shadows: 8, temperature: 18, tint: 4, fade: 8, splitToning: { shadowHue: 36, shadowSaturation: 18, highlightHue: 44, highlightSaturation: 24, balance: 8 } }],
  ['cinema-cold', 'Cold Cinema', 'Cinematic', 'Crisp steel-blue thriller grade with clean highlights.', { exposure: -4, contrast: 16, highlights: -12, temperature: -22, tint: -4, saturation: -14, splitToning: { shadowHue: 215, shadowSaturation: 30, highlightHue: 198, highlightSaturation: 16, balance: -8 } }],
  ['cinema-urban', 'Urban Cinema', 'Cinematic', 'Gritty city contrast with metallic blues and crisp detail.', { contrast: 18, highlights: -16, shadows: 12, temperature: -8, saturation: -12, clarity: 20, sharpen: 16, grain: 10 }],
  ['cinema-night', 'Night Cinema', 'Cinematic', 'Neon-ready evening grade preserving dark street ambiance.', { exposure: -4, contrast: 16, highlights: -22, shadows: 16, temperature: -12, vibrance: 20, splitToning: { shadowHue: 225, shadowSaturation: 28, highlightHue: 35, highlightSaturation: 22, balance: 5 }, vignette: 20 }],
  ['cinema-vintage', 'Vintage Cinema', 'Cinematic', '70mm retro theatrical look with faded shadows and warm cream highs.', { contrast: 10, highlights: -16, shadows: 10, fade: 18, temperature: 12, saturation: -16, grain: 18, splitToning: { shadowHue: 170, shadowSaturation: 16, highlightHue: 46, highlightSaturation: 24, balance: 6 } }],

  // C. LANDSCAPE PRESETS (10)
  ['land-nature-vibrance', 'Nature Vibrance', 'Landscape', 'Lush greens and natural sky clarity without artificial clipping.', { contrast: 10, highlights: -18, shadows: 16, vibrance: 26, saturation: 6, clarity: 12, sharpen: 14 }],
  ['land-mountain', 'Mountain View', 'Landscape', 'Crisp alpine contrast with deep rock texture and cool air.', { contrast: 14, highlights: -22, shadows: 18, temperature: -6, vibrance: 18, clarity: 20, sharpen: 18 }],
  ['land-forest', 'Green Forest', 'Landscape', 'Deep emerald woodland tones with rich shadow depth.', { contrast: 12, highlights: -14, shadows: 10, tint: -10, vibrance: 20, clarity: 14, splitToning: { shadowHue: 155, shadowSaturation: 18, highlightHue: 85, highlightSaturation: 10, balance: 0 } }],
  ['land-blue-sky', 'Blue Sky', 'Landscape', 'Rich azure sky recovery with crisp cloud highlights.', { contrast: 10, highlights: -28, shadows: 14, temperature: -8, vibrance: 24, clarity: 12 }],
  ['land-golden-sunset', 'Golden Sunset', 'Landscape', 'Warm radiant dusk hues across clouds and horizon.', { exposure: 4, contrast: 12, highlights: -24, shadows: 18, temperature: 26, tint: 8, vibrance: 22, splitToning: { shadowHue: 265, shadowSaturation: 12, highlightHue: 35, highlightSaturation: 28, balance: 12 } }],
  ['land-sunrise', 'Sunrise', 'Landscape', 'Soft rose-gold morning glow with lifted shadow mist.', { exposure: 8, highlights: -16, shadows: 22, temperature: 18, tint: 10, vibrance: 18, fade: 6 }],
  ['land-ocean-blue', 'Ocean Blue', 'Landscape', 'Clean coastal turquoise and bright sunlit water highlights.', { contrast: 10, highlights: -18, shadows: 12, temperature: -16, tint: -6, vibrance: 24, clarity: 14 }],
  ['land-travel', 'Travel Landscape', 'Landscape', 'Punchy postcard color with balanced shadow recovery.', { exposure: 4, contrast: 12, highlights: -20, shadows: 20, temperature: 6, vibrance: 22, clarity: 14, sharpen: 14 }],
  ['land-dramatic', 'Dramatic Landscape', 'Landscape', 'Stormy micro-contrast and deep atmospheric sky weight.', { exposure: -4, contrast: 22, highlights: -32, shadows: 16, blacks: -12, clarity: 26, sharpen: 18, vignette: 22 }],
  ['land-natural', 'Natural Landscape', 'Landscape', 'True-to-life outdoor balance with gentle dynamic expansion.', { contrast: 6, highlights: -14, shadows: 14, vibrance: 12, clarity: 8, sharpen: 10 }],

  // D. VINTAGE & FILM PRESETS (10)
  ['film-vintage', 'Vintage Film', 'Vintage & Film', 'Classic analog print warmth with lifted blacks and subtle grain.', { contrast: 8, highlights: -14, shadows: 12, fade: 18, temperature: 14, saturation: -14, grain: 18 }],
  ['film-classic', 'Classic Film', 'Vintage & Film', 'Balanced 35mm daylight film stock with rich midtones.', { contrast: 12, highlights: -12, shadows: 10, temperature: 8, vibrance: 8, fade: 10, grain: 14 }],
  ['film-analog', 'Analog Film', 'Vintage & Film', 'Organic color rendition with soft highlights and fine grain.', { contrast: 10, highlights: -18, shadows: 14, tint: -4, saturation: -8, fade: 12, grain: 20, splitToning: { shadowHue: 150, shadowSaturation: 12, highlightHue: 45, highlightSaturation: 14, balance: 0 } }],
  ['film-retro-color', 'Retro Color', 'Vintage & Film', 'Punchy 1970s slide film warmth with nostalgic teal shadows.', { contrast: 14, highlights: -12, temperature: 16, vibrance: 14, fade: 14, grain: 16, splitToning: { shadowHue: 185, shadowSaturation: 22, highlightHue: 42, highlightSaturation: 24, balance: 4 } }],
  ['film-faded', 'Faded Film', 'Vintage & Film', 'Airy lifted shadow floor with soft desaturated pastels.', { contrast: -6, highlights: -16, shadows: 18, fade: 28, saturation: -20, grain: 14 }],
  ['film-matte', 'Matte Film', 'Vintage & Film', 'Velvety matte shadow roll-off with clean neutral whites.', { contrast: 10, highlights: -14, blacks: 10, fade: 24, saturation: -14, clarity: 6, grain: 10 }],
  ['film-warm-retro', 'Warm Retro', 'Vintage & Film', 'Sun-bleached golden afternoon film nostalgia.', { exposure: 4, contrast: 6, temperature: 24, tint: 6, saturation: -10, fade: 18, grain: 16 }],
  ['film-old-photo', 'Old Photograph', 'Vintage & Film', 'Archival sepia-amber print aesthetic with aged vignette.', { contrast: 12, temperature: 28, saturation: -68, fade: 20, grain: 24, vignette: 30 }],
  ['film-polaroid', 'Polaroid Inspired', 'Vintage & Film', 'Instant print contrast with creamy highlights and cool shadow tint.', { contrast: 10, highlights: -10, shadows: 12, fade: 20, saturation: -8, splitToning: { shadowHue: 195, shadowSaturation: 20, highlightHue: 48, highlightSaturation: 18, balance: 0 }, grain: 12 }],
  ['film-nostalgic', 'Nostalgic Film', 'Vintage & Film', 'Soft dreamy memory tone with gentle highlight glow.', { contrast: 6, highlights: -14, shadows: 14, temperature: 12, saturation: -14, fade: 16, grain: 15, creative: { blur: 0, blurType: 'gaussian', glow: 14, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 0 } }],

  // E. BLACK & WHITE PRESETS (6)
  ['bw-classic', 'Classic B&W', 'Black & White', 'Balanced panchromatic monochrome with rich midtone grays.', { saturation: -100, contrast: 14, highlights: -12, shadows: 10, clarity: 10, sharpen: 12 }],
  ['bw-high-contrast', 'High Contrast B&W', 'Black & White', 'Bold architectural blacks and crisp luminous whites.', { saturation: -100, contrast: 32, highlights: 10, shadows: -16, blacks: -14, whites: 12, clarity: 18 }],
  ['bw-soft', 'Soft B&W', 'Black & White', 'Gentle tonal roll-off ideal for serene portraits and mist.', { saturation: -100, contrast: -4, highlights: -16, shadows: 18, fade: 14, clarity: -4 }],
  ['bw-dramatic', 'Dramatic B&W', 'Black & White', 'Moody low-key silver gelatin look with edge vignette.', { saturation: -100, exposure: -6, contrast: 28, highlights: -18, shadows: -14, clarity: 22, vignette: 28 }],
  ['bw-fine-art', 'Fine Art B&W', 'Black & White', 'Gallery exhibition monochrome with silky highlights and depth.', { saturation: -100, contrast: 18, highlights: -14, shadows: 14, whites: 10, blacks: -8, clarity: 14, sharpen: 14 }],
  ['bw-film-mono', 'Film Monochrome', 'Black & White', 'Authentic Tri-X inspired silver grain and lifted matte blacks.', { saturation: -100, contrast: 20, fade: 12, grain: 22, clarity: 14 }],

  // F. WEDDING PRESETS (6)
  ['wed-classic', 'Wedding Classic', 'Wedding', 'True-to-life whites, soft greens, and natural luminous skin.', { exposure: 8, contrast: 6, highlights: -20, shadows: 18, temperature: 6, vibrance: 10, clarity: 4 }],
  ['wed-romantic-warm', 'Romantic Warm', 'Wedding', 'Soft golden warmth with creamy dress highlight detail.', { exposure: 8, highlights: -22, shadows: 20, temperature: 14, tint: 6, vibrance: 10, fade: 6 }],
  ['wed-soft', 'Soft Wedding', 'Wedding', 'Airy fine-art film brightness with delicate pastel tones.', { exposure: 12, contrast: -4, highlights: -22, shadows: 24, saturation: -8, vibrance: 12, fade: 10 }],
  ['wed-bright', 'Bright Wedding', 'Wedding', 'Crisp luminous reception and daylight ceremony polish.', { exposure: 14, brightness: 6, highlights: -20, shadows: 22, whites: 10, vibrance: 12 }],
  ['wed-elegant', 'Elegant Wedding', 'Wedding', 'Editorial ceremony grade with refined contrast and neutral whites.', { exposure: 6, contrast: 10, highlights: -18, shadows: 16, temperature: 2, vibrance: 8, sharpen: 12 }],
  ['wed-golden', 'Golden Wedding', 'Wedding', 'Sunlit golden-hour bridal glow with soft highlight bloom.', { exposure: 8, highlights: -16, shadows: 18, temperature: 20, vibrance: 14, creative: { blur: 0, blurType: 'gaussian', glow: 14, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 0 } }],

  // G. PRODUCT PHOTOGRAPHY (6)
  ['prod-clean', 'Clean Product', 'Product', 'Neutral studio accuracy with crisp surface definition.', { exposure: 6, contrast: 10, highlights: -12, shadows: 14, whites: 10, clarity: 14, sharpen: 18 }],
  ['prod-white-studio', 'White Studio', 'Product', 'Bright clean background lift while retaining product texture.', { exposure: 14, contrast: 12, highlights: 12, shadows: 16, whites: 22, clarity: 14, sharpen: 20 }],
  ['prod-commercial', 'Commercial Bright', 'Product', 'Punchy e-commerce pop with accurate saturated branding colors.', { exposure: 8, contrast: 14, highlights: -10, shadows: 16, vibrance: 18, clarity: 16, sharpen: 22 }],
  ['prod-detail', 'Detail Enhancement', 'Product', 'Maximum micro-contrast for metal, leather, and watch dials.', { contrast: 14, highlights: -16, shadows: 18, clarity: 28, sharpen: 28 }],
  ['prod-pro', 'Professional Product', 'Product', 'Balanced luxury catalog contrast with subtle vignette focus.', { contrast: 14, highlights: -14, shadows: 12, blacks: -8, vibrance: 10, clarity: 18, sharpen: 20, vignette: 12 }],
  ['prod-natural', 'Natural Product', 'Product', 'Soft organic daylight look for ceramics, wood, and textiles.', { exposure: 4, contrast: 6, highlights: -14, shadows: 14, temperature: 6, vibrance: 10, clarity: 10, sharpen: 14 }],

  // H. FOOD PHOTOGRAPHY (6)
  ['food-natural', 'Food Natural', 'Food', 'Fresh true-color culinary presentation with soft light.', { exposure: 6, contrast: 8, highlights: -14, shadows: 16, temperature: 6, vibrance: 14, clarity: 10, sharpen: 14 }],
  ['food-restaurant', 'Restaurant Warm', 'Food', 'Cozy amber dining table warmth and appetizing depth.', { exposure: 4, contrast: 12, highlights: -14, shadows: 14, temperature: 18, vibrance: 16, clarity: 12, vignette: 16 }],
  ['food-fresh', 'Fresh Food', 'Food', 'Crisp bright greens and vibrant produce highlights.', { exposure: 8, contrast: 8, highlights: -12, shadows: 16, temperature: -4, vibrance: 24, clarity: 12, sharpen: 16 }],
  ['food-vibrant', 'Vibrant Food', 'Food', 'Bold saturated color pop for editorial menu photography.', { exposure: 6, contrast: 14, highlights: -14, shadows: 14, temperature: 8, vibrance: 26, saturation: 12, clarity: 14, sharpen: 18 }],
  ['food-dark', 'Dark Food', 'Food', 'Chiaroscuro moody tabletop look highlighting plated textures.', { exposure: -6, contrast: 20, highlights: -16, shadows: 8, blacks: -14, temperature: 8, clarity: 20, sharpen: 18, vignette: 26 }],
  ['food-commercial', 'Commercial Food', 'Food', 'Bright appetizing clarity tailored for delivery and menus.', { exposure: 10, contrast: 12, highlights: -14, shadows: 20, temperature: 8, vibrance: 20, clarity: 14, sharpen: 20 }],

  // I. CREATIVE EFFECTS (10)
  ['cre-dreamy-glow', 'Dreamy Glow', 'Creative Effects', 'Soft luminous bloom with pastel warmth and gentle fade.', { exposure: 8, contrast: -6, highlights: -12, shadows: 18, fade: 14, temperature: 10, creative: { blur: 0, blurType: 'gaussian', glow: 34, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 0 } }],
  ['cre-soft-focus', 'Soft Focus', 'Creative Effects', 'Gentle lens diffusion with smooth romantic highlights.', { exposure: 6, clarity: -14, creative: { blur: 2, blurType: 'lens', glow: 22, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 0 } }],
  ['cre-dramatic-light', 'Dramatic Light', 'Creative Effects', 'Sculpted spotlight contrast with dark outer falloff.', { contrast: 24, highlights: 10, shadows: -16, clarity: 22, vignette: 40 }],
  ['cre-neon-night', 'Neon Night', 'Creative Effects', 'Electric magenta-cyan night grade for city lights.', { contrast: 18, highlights: -18, shadows: 14, vibrance: 32, splitToning: { shadowHue: 200, shadowSaturation: 36, highlightHue: 315, highlightSaturation: 30, balance: 0 } }],
  ['cre-fantasy', 'Fantasy Color', 'Creative Effects', 'Ethereal violet-amber color shift with soft glow.', { contrast: 8, vibrance: 24, hue: -14, splitToning: { shadowHue: 265, shadowSaturation: 28, highlightHue: 42, highlightSaturation: 24, balance: 0 }, creative: { blur: 0, blurType: 'gaussian', glow: 18, halftone: 0, duotone: false, duotoneShadow: '#000', duotoneHighlight: '#fff', posterize: 0, sketch: 0, watercolor: 0, highPass: 0 } }],
  ['cre-matte', 'Matte Color', 'Creative Effects', 'Modern editorial flat-black matte aesthetic.', { contrast: 8, blacks: 12, fade: 26, saturation: -14, clarity: 6 }],
  ['cre-pastel', 'Pastel', 'Creative Effects', 'Airy bright low-contrast pastel palette.', { exposure: 12, contrast: -14, highlights: -18, shadows: 24, saturation: -20, vibrance: 18, fade: 18 }],
  ['cre-high-contrast', 'High Contrast', 'Creative Effects', 'Bold graphic punch with deep shadows and bright highlights.', { contrast: 34, blacks: -14, whites: 14, clarity: 20, sharpen: 16 }],
  ['cre-hdr', 'HDR Inspired', 'Creative Effects', 'Wide dynamic range recovery revealing every shadow and sky detail.', { contrast: 14, highlights: -44, shadows: 42, clarity: 28, vibrance: 22, sharpen: 20 }],
  ['cre-duotone', 'Duotone', 'Creative Effects', 'Two-tone editorial cobalt & warm amber print effect.', { contrast: 14, creative: { blur: 0, blurType: 'gaussian', glow: 0, halftone: 0, duotone: true, duotoneShadow: '#1e1b4b', duotoneHighlight: '#fbbf24', posterize: 0, sketch: 0, watercolor: 0, highPass: 0 } }],

  // J. STREET PHOTOGRAPHY (6)
  ['street-documentary', 'Documentary 35mm', 'Street Photography', 'Authentic candid street contrast with balanced shadows.', { contrast: 14, highlights: -16, shadows: 14, saturation: -10, clarity: 16, grain: 14, sharpen: 14 }],
  ['street-rain', 'Rainy Pavement', 'Street Photography', 'Cool asphalt blues paired with glowing warm storefront lights.', { contrast: 16, highlights: -18, shadows: 12, temperature: -10, vibrance: 16, clarity: 18, splitToning: { shadowHue: 210, shadowSaturation: 26, highlightHue: 36, highlightSaturation: 24, balance: 0 } }],
  ['street-grit', 'Urban Grit', 'Street Photography', 'High-clarity desaturated city texture with strong vignette.', { contrast: 22, highlights: -14, shadows: 10, saturation: -28, clarity: 26, grain: 18, vignette: 24 }],
  ['street-tokyo', 'After Hours', 'Street Photography', 'Moody nocturnal street balance with vibrant neon highlights.', { contrast: 16, highlights: -20, shadows: 18, temperature: -12, vibrance: 26, clarity: 14 }],
  ['street-candid', 'Candid Daylight', 'Street Photography', 'Crisp sunlit street contrast with natural neutral tones.', { exposure: 4, contrast: 12, highlights: -18, shadows: 14, clarity: 14, sharpen: 14 }],
  ['street-noir', 'Street Noir', 'Street Photography', 'Hard-boiled high-contrast black and white street look.', { saturation: -100, contrast: 30, blacks: -16, clarity: 22, grain: 18, vignette: 26 }],

  // K. ARCHITECTURE (5)
  ['arch-clean', 'Modern Concrete', 'Architecture', 'Neutral architectural balance emphasizing geometric lines.', { contrast: 14, highlights: -18, shadows: 16, temperature: -6, saturation: -16, clarity: 24, sharpen: 20 }],
  ['arch-brutalist', 'Brutalist Stone', 'Architecture', 'Dramatic low-saturation structure with heavy shadow depth.', { contrast: 24, highlights: -16, shadows: 10, saturation: -42, clarity: 30, sharpen: 22 }],
  ['arch-interior', 'Interior Daylight', 'Architecture', 'Balanced warm-neutral indoor lighting with bright shadow lift.', { exposure: 8, contrast: 8, highlights: -22, shadows: 26, temperature: 4, clarity: 14, sharpen: 16 }],
  ['arch-glass', 'Steel & Glass', 'Architecture', 'Cool cyan-slate facade polish with crisp reflections.', { contrast: 16, highlights: -20, shadows: 14, temperature: -14, vibrance: 14, clarity: 22, sharpen: 20 }],
  ['arch-minimal', 'Minimalist White', 'Architecture', 'Airy bright geometric clean lines with gentle highlight lift.', { exposure: 12, contrast: 8, whites: 16, shadows: 18, saturation: -12, clarity: 14 }],

  // L. NIGHT PHOTOGRAPHY (5)
  ['night-clear', 'Clear Night', 'Night Photography', 'Noise-reduced shadow lift preserving deep midnight skies.', { exposure: 10, contrast: 12, highlights: -24, shadows: 28, denoise: 26, sharpen: 12, temperature: -8 }],
  ['night-astro', 'Starry Sky', 'Night Photography', 'Crisp night clarity and cool starlight contrast.', { exposure: 12, contrast: 18, highlights: -16, shadows: 24, temperature: -12, clarity: 22, denoise: 24, vibrance: 18 }],
  ['night-city-lights', 'City Lights', 'Night Photography', 'Rich bokeh contrast with deep blacks and vibrant signs.', { contrast: 18, highlights: -24, shadows: 14, blacks: -10, vibrance: 24, clarity: 14, denoise: 16 }],
  ['night-tungsten', 'Warm Tungsten', 'Night Photography', 'Corrects harsh orange streetlights into cinematic evening gold.', { exposure: 4, contrast: 14, highlights: -20, shadows: 18, temperature: -16, tint: 4, vibrance: 12, denoise: 18 }],
  ['night-midnight', 'Midnight Blue', 'Night Photography', 'Deep sapphire blue hour mood with soft highlight roll-off.', { exposure: 4, contrast: 14, highlights: -18, shadows: 16, temperature: -20, vibrance: 16, splitToning: { shadowHue: 222, shadowSaturation: 28, highlightHue: 40, highlightSaturation: 12, balance: 0 } }],

  // M. SOCIAL MEDIA (6)
  ['social-clean-pop', 'Clean Pop', 'Social Media', 'Vibrant modern feed-ready polish with crisp contrast.', { exposure: 6, contrast: 12, highlights: -16, shadows: 16, vibrance: 22, clarity: 10, sharpen: 16 }],
  ['social-warm-feed', 'Warm Aesthetic', 'Social Media', 'Cohesive beige-amber lifestyle look for curated feeds.', { exposure: 6, contrast: 6, highlights: -18, shadows: 16, temperature: 14, saturation: -8, vibrance: 12, fade: 8 }],
  ['social-airy-bright', 'Airy Bright', 'Social Media', 'Fresh sunlit lightness with clean whites and soft contrast.', { exposure: 14, contrast: 2, highlights: -18, shadows: 22, whites: 12, vibrance: 12 }],
  ['social-creator', 'Creator Crisp', 'Social Media', 'High-clarity thumbnail & reel punch that stands out on mobile.', { exposure: 6, contrast: 16, highlights: -16, shadows: 18, vibrance: 24, clarity: 18, sharpen: 22 }],
  ['social-moody-feed', 'Moody Minimal', 'Social Media', 'Muted charcoal tones with warm highlights for lifestyle grids.', { exposure: -4, contrast: 14, highlights: -20, shadows: 8, saturation: -20, fade: 14, temperature: 6 }],
  ['social-summer', 'Summer Glow', 'Social Media', 'Sun-drenched teal water and golden skin warmth.', { exposure: 6, contrast: 10, highlights: -14, shadows: 16, temperature: 12, vibrance: 22, splitToning: { shadowHue: 188, shadowSaturation: 16, highlightHue: 42, highlightSaturation: 20, balance: 4 } }],

  // N. FASHION (5)
  ['fash-editorial', 'Editorial Vogue', 'Fashion', 'High-contrast magazine polish with sculpted neutral skin.', { contrast: 20, highlights: -16, shadows: 8, blacks: -10, saturation: -10, clarity: 16, sharpen: 18 }],
  ['fash-runway', 'Runway Crisp', 'Fashion', 'Clean balanced stage lighting with fabric texture detail.', { exposure: 4, contrast: 14, highlights: -18, shadows: 14, clarity: 18, sharpen: 20 }],
  ['fash-luxury-dark', 'Luxury Dark', 'Fashion', 'Rich obsidian shadows with warm metallic highlight sheen.', { exposure: -6, contrast: 20, highlights: -14, blacks: -14, temperature: 6, saturation: -14, vignette: 24 }],
  ['fash-streetwear', 'Streetwear Cool', 'Fashion', 'Crisp slate undertones with punchy sneaker and garment colors.', { contrast: 16, highlights: -14, shadows: 12, temperature: -10, vibrance: 18, clarity: 16 }],
  ['fash-film-look', 'Lookbook 120mm', 'Fashion', 'Medium-format film softness with rich organic shadow depth.', { contrast: 12, highlights: -16, shadows: 14, fade: 10, temperature: 6, grain: 12, clarity: 8 }],

  // O. WARM & COOL (5)
  ['wc-amber', 'Warm Amber', 'Warm & Cool', 'Gentle sunlit golden shift across midtones and highlights.', { temperature: 22, tint: 4, contrast: 6, vibrance: 10 }],
  ['wc-nordic', 'Nordic Cool', 'Warm & Cool', 'Crisp icy blue balance with clean neutral highlights.', { temperature: -22, tint: -2, contrast: 10, highlights: -10, vibrance: 8 }],
  ['wc-sunrise-peach', 'Peach Warmth', 'Warm & Cool', 'Soft coral-peach warmth ideal for golden hour scenes.', { temperature: 16, tint: 12, highlights: -12, shadows: 12, vibrance: 12 }],
  ['wc-arctic', 'Arctic Slate', 'Warm & Cool', 'Cool desaturated slate blue tone for minimalist winter frames.', { temperature: -24, saturation: -18, contrast: 12, clarity: 10 }],
  ['wc-dual-tone', 'Warm & Cool Balance', 'Warm & Cool', 'Cool shadow depth balanced against warm sunlit highlights.', { contrast: 12, splitToning: { shadowHue: 210, shadowSaturation: 24, highlightHue: 40, highlightSaturation: 24, balance: 0 } }],

  // P. PROFESSIONAL RETOUCHING (4)
  ['retouch-skin-clean', 'Natural Skin Polish', 'Professional Retouching', 'Even skin luminosity with subtle blemish smoothing and eye sharpness.', { exposure: 4, highlights: -14, shadows: 14, clarity: -6, denoise: 18, sharpen: 14, vibrance: 8 }],
  ['retouch-color-neutral', 'Neutral Color Balance', 'Professional Retouching', 'True white balance calibration and accurate midtone contrast.', { contrast: 8, highlights: -12, shadows: 12, whites: 6, blacks: -4, clarity: 8, sharpen: 12 }],
  ['retouch-recover', 'Highlight & Shadow Rescue', 'Professional Retouching', 'Recovers blown highlights and lifts crushed dark regions cleanly.', { highlights: -48, shadows: 44, contrast: 8, clarity: 10, denoise: 12 }],
  ['retouch-sharp-detail', 'Optical Sharpness', 'Professional Retouching', 'Edge-aware clarity and crisp lens micro-contrast boost.', { contrast: 8, clarity: 22, sharpen: 32 }],

  // Q. RESOLUTION & CLARITY PRESETS (6)
  ['res-hd-crisp', 'HD Super Clarity', 'Resolution & Clarity', 'Edge-directed micro-contrast & optical sharpening for crisp HD/2× output.', { contrast: 10, highlights: -8, shadows: 8, clarity: 24, sharpen: 36, denoise: 10 }],
  ['res-4k-clarity', '4K Ultra Detail', 'Resolution & Clarity', 'Studio high-definition separation with deep dynamic recovery and fine texture.', { contrast: 14, highlights: -14, shadows: 14, vibrance: 10, clarity: 28, sharpen: 40, denoise: 12 }],
  ['res-portrait-hd', 'Portrait HD Recover', 'Resolution & Clarity', 'Restores eye/hair acuity while smoothing compression & high-ISO skin noise.', { exposure: 4, contrast: 8, highlights: -12, shadows: 14, clarity: 10, denoise: 24, sharpen: 26, vibrance: 8 }],
  ['res-text-edge', 'Scan & Text Crisp', 'Resolution & Clarity', 'Clean contrast & razor-sharp edge recovery for documents, logos, and screenshots.', { contrast: 22, whites: 10, blacks: -8, clarity: 30, sharpen: 45, denoise: 14 }],
  ['res-artifact-clean', 'Artifact & Blur Rescue', 'Resolution & Clarity', 'Suppresses JPEG compression blocks and softly restores soft-focus photos.', { contrast: 10, highlights: -10, shadows: 12, denoise: 34, clarity: 18, sharpen: 30 }],
  ['res-print-master', 'Print Master 300DPI', 'Resolution & Clarity', 'Balanced print-ready clarity, tonal latitude, and crisp output definition.', { contrast: 12, highlights: -14, shadows: 14, clarity: 22, sharpen: 34, denoise: 10, vibrance: 6 }],
];

export const BUILTIN_PRESETS: PresetDefinition[] = SEEDS.map(
  ([id, name, category, description, parameters, tags]) => ({
    id,
    name,
    category,
    description,
    parameters,
    tags: tags ?? [category.toLowerCase(), ...name.toLowerCase().split(' ')],
    isCustom: false,
  })
);

export const PRESET_CATEGORIES: PresetDefinition['category'][] = [
  'Portrait',
  'Cinematic',
  'Landscape',
  'Vintage & Film',
  'Black & White',
  'Wedding',
  'Product',
  'Food',
  'Creative Effects',
  'Street Photography',
  'Architecture',
  'Night Photography',
  'Social Media',
  'Fashion',
  'Warm & Cool',
  'Professional Retouching',
  'Resolution & Clarity',
];
