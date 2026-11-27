/** @type {import('tailwindcss').Config} */
module.exports = {
    darkMode: ["class"],
    content: ["./index.html", "./src/**/*.{ts,tsx,js,jsx}"],
  theme: {
  	extend: {
		fontFamily: {
			inter: ['var(--font-inter)'],
			syne: ['var(--font-syne)'],
			ui: ['var(--font-ui)'],
			code: ['var(--font-code)']
		},
  		borderRadius: {
  			none: '0px',
  			sm: 'calc(var(--radius) - 0px)',
  			DEFAULT: 'var(--radius)',
  			md: 'calc(var(--radius) + 1px)',
  			lg: 'calc(var(--radius) + 2px)',
  			xl: 'calc(var(--radius) + 3px)',
  			'2xl': 'calc(var(--radius) + 4px)',
  			'3xl': 'calc(var(--radius) + 6px)'
  		},
  		colors: {
  			ca: {
  				canvas: '#F8FAFC',
  				card: '#FFFFFF',
  				line: '#E2E8F0',
  				primary: '#4F46E5',
  				personal: '#0EA5E9',
  				team: '#8B5CF6',
  				active: '#10B981',
  				sync: '#F59E0B'
  			},
  			background: 'hsl(var(--background))',
  			foreground: 'hsl(var(--foreground))',
  			card: {
  				DEFAULT: 'hsl(var(--card))',
  				foreground: 'hsl(var(--card-foreground))'
  			},
  			popover: {
  				DEFAULT: 'hsl(var(--popover))',
  				foreground: 'hsl(var(--popover-foreground))'
  			},
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				foreground: 'hsl(var(--primary-foreground))'
  			},
  			secondary: {
  				DEFAULT: 'hsl(var(--secondary))',
  				foreground: 'hsl(var(--secondary-foreground))'
  			},
  			muted: {
  				DEFAULT: 'hsl(var(--muted))',
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			accent: {
  				DEFAULT: 'hsl(var(--accent))',
  				foreground: 'hsl(var(--accent-foreground))'
  			},
  			destructive: {
  				DEFAULT: 'hsl(var(--destructive))',
  				foreground: 'hsl(var(--destructive-foreground))'
  			},
  			border: 'hsl(var(--border))',
  			input: 'hsl(var(--input))',
  			ring: 'hsl(var(--ring))',
  			chart: {
  				'1': 'hsl(var(--chart-1))',
  				'2': 'hsl(var(--chart-2))',
  				'3': 'hsl(var(--chart-3))',
  				'4': 'hsl(var(--chart-4))',
  				'5': 'hsl(var(--chart-5))'
  			},
  			sidebar: {
  				DEFAULT: 'hsl(var(--sidebar-background))',
  				foreground: 'hsl(var(--sidebar-foreground))',
  				primary: 'hsl(var(--sidebar-primary))',
  				'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
  				accent: 'hsl(var(--sidebar-accent))',
  				'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
  				border: 'hsl(var(--sidebar-border))',
  				ring: 'hsl(var(--sidebar-ring))'
  			}
  		},
  		keyframes: {
  			'accordion-down': {
  				from: {
  					height: '0'
  				},
  				to: {
  					height: 'var(--radix-accordion-content-height)'
  				}
  			},
  			'accordion-up': {
  				from: {
  					height: 'var(--radix-accordion-content-height)'
  				},
  				to: {
  					height: '0'
  				}
  			},
  			'flash-red': {
  				'0%, 100%': { opacity: '1' },
  				'50%': { opacity: '0.2' }
  			},
  			'voice-wave': {
  				'0%, 100%': { transform: 'scaleY(0.25)' },
  				'50%': { transform: 'scaleY(1)' }
  			},
  			'scroll-left': {
  				'0%': { transform: 'translateX(0)' },
  				'100%': { transform: 'translateX(-50%)' }
  			}
  		},
  		animation: {
  			'accordion-down': 'accordion-down 0.2s ease-out',
  			'accordion-up': 'accordion-up 0.2s ease-out',
  			'flash-red': 'flash-red 0.8s ease-in-out infinite',
  			'voice-wave': 'voice-wave 0.9s ease-in-out infinite',
  			'scroll-left': 'scroll-left 40s linear infinite'
  		}
  	}
  },
  plugins: [require("tailwindcss-animate")],
}