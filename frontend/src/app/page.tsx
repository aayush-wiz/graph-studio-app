"use client";

import { Square, ChevronDown } from "lucide-react";

const LandingPage = () => {
  return (
    <div className="min-h-screen bg-[#1a1a1a] text-white">
      {/* Fixed Top Navigation - Full Width */}
      <header className="h-14 border-b border-gray-800 flex items-center justify-between px-6 bg-[#1a1a1a] fixed top-0 left-0 right-0 z-50">
        <div className="flex items-center gap-2">
          <Square className="w-5 h-5" />
          <span className="text-lg font-medium">MotionGraphs</span>
        </div>
        <div className="flex items-center gap-4">
          <a
            href="#"
            className="text-gray-300 text-sm hover:text-white transition-colors"
          >
            Contact us
          </a>
          <a
            href="/login"
            className="text-gray-300 text-sm hover:text-white transition-colors"
          >
            Login
          </a>
          <a
            href="/dashboard"
            className="px-4 py-1.5 text-sm border border-white hover:bg-white hover:text-black transition-all"
          >
            Try the editor
          </a>
          <a
            href="/register"
            className="px-4 py-1.5 text-sm bg-white text-black hover:bg-gray-200 transition-all"
          >
            Start integrating
          </a>
        </div>
      </header>

      <div className="flex pt-14">
        {/* Fixed Sidebar - Below Header */}
        <aside className="w-64 bg-[#0f0f0f] border-r border-gray-800 flex flex-col fixed left-0 top-14 bottom-0 overflow-y-auto">
          {/* Sidebar Header */}
          <div className="p-6 border-b border-gray-800">
            <h3 className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-4">
              MotionGraphs Studio
            </h3>
            <nav className="space-y-1">
              <a
                href="/dashboard"
                className="block text-white text-sm hover:text-gray-300 transition-colors py-1.5"
              >
                Start designing
              </a>
              <a
                href="/register"
                className="block text-white text-sm hover:text-gray-300 transition-colors py-1.5"
              >
                Sign up
              </a>
              <a
                href="#"
                className="block text-white text-sm hover:text-gray-300 transition-colors py-1.5"
              >
                Features
              </a>
              <a
                href="/pricing"
                className="block text-white text-sm hover:text-gray-300 transition-colors py-1.5"
              >
                Pricing
              </a>
              <a
                href="#"
                className="block text-white text-sm hover:text-gray-300 transition-colors py-1.5"
              >
                Community
              </a>
            </nav>
          </div>

          {/* SDK Section */}
          <div className="p-6 border-b border-gray-800">
            <h3 className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-4">
              MotionGraphs SDK
            </h3>
            <nav className="space-y-1">
              <a
                href="#"
                className="block text-white text-sm hover:text-gray-300 transition-colors py-1.5"
              >
                Overview
              </a>
              <a
                href="#"
                className="block text-white text-sm hover:text-gray-300 transition-colors py-1.5"
              >
                Request access
              </a>
              <a
                href="/docs"
                className="block text-white text-sm hover:text-gray-300 transition-colors py-1.5"
              >
                Docs
              </a>
              <button className="flex items-center justify-between w-full text-white text-sm hover:text-gray-300 transition-colors py-1.5">
                <span>Product</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <button className="flex items-center justify-between w-full text-white text-sm hover:text-gray-300 transition-colors py-1.5">
                <span>Resources</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <a
                href="#"
                className="block text-white text-sm hover:text-gray-300 transition-colors py-1.5"
              >
                Community
              </a>
            </nav>
          </div>

          {/* Links Section */}
          <div className="p-6 flex-1">
            <h3 className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-4">
              Links
            </h3>
            <nav className="space-y-1">
              <a
                href="#"
                className="block text-white text-sm hover:text-gray-300 transition-colors py-1.5"
              >
                Contact us
              </a>
              <button className="flex items-center justify_between w-full text-white text-sm hover:text-gray-300 transition-colors py-1.5">
                <span>Legal</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <a
                href="#"
                className="block text-white text-sm hover:text-gray-300 transition-colors py-1.5"
              >
                Changelog
              </a>
            </nav>
          </div>
        </aside>

        {/* Main Content - with margin to account for sidebar */}
        <main className="flex-1 ml-64 overflow-x-hidden">
          {/* Hero Section */}
          <section className="min-h-screen flex items-center px-8 lg:px-12 py-16 max-w-[1400px] mx-auto">
            <div className="w-full max-w-5xl">
              <div
                className="text-5xl md:text-6xl font-poppins leading-tight mb-10"
                style={{
                  fontWeight: 300,
                  fontFamily: "var(--font-poppins), sans-serif",
                }}
              >
                Modern image and video
                <br />
                editing platform that
                <br />
                integrates with your business
              </div>

              <div className="flex gap-3 mb-16">
                <a
                  href="/register"
                  className="px-6 py-2 text-sm bg-white text-black hover:bg-gray-200 transition-all"
                >
                  Start integrating
                </a>
                <a
                  href="/dashboard"
                  className="px-6 py-2 text-sm border border-white hover:bg-white hover:text-black transition-all"
                >
                  Try the editor
                </a>
              </div>

              {/* Trusted By */}
              <div>
                <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-4">
                  Trusted by
                </p>
                <div className="flex items-center gap-8 flex-wrap">
                  <div>
                    <p className="text-2xl font-medium">100,000+</p>
                    <p className="text-[10px] text-gray-500 uppercase tracking-wider">
                      Creators
                    </p>
                  </div>
                  <div>
                    <p className="text-2xl font-medium">200+</p>
                    <p className="text-[10px] text-gray-500 uppercase tracking-wider">
                      Businesses
                    </p>
                  </div>
                  <div className="flex items-center gap-6 ml-8">
                    <div className="text-gray-500 text-lg font-light">
                      lovepop
                    </div>
                    <div className="text-gray-500 text-lg font-light">
                      unbounce
                    </div>
                    <div className="text-gray-500 text-lg font-light">
                      PostGrid
                    </div>
                    <div className="text-gray-500 text-lg font-light">
                      Aryeo
                    </div>
                    <div className="text-gray-500 text-lg font-light">
                      Predis.ai
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Second Section */}
          <section className="min-h-screen bg-white text-black px-8 lg:px-12 py-16 flex items-center">
            <div className="w-full max-w-[1400px] mx-auto">
              <div className="max-w-4xl mb-12">
                <p className="text-2xl md:text-3xl font-light leading-relaxed mb-6">
                  MotionGraphs makes it easy to create and customize images and
                  videos — from hands-on design to fully automated workflows.
                </p>
                <p className="text-2xl md:text-3xl font-light leading-relaxed">
                  Start creating banners, ads, reels — any visuals you need —
                  with{" "}
                  <a
                    href="/dashboard"
                    className="text-blue-600 hover:underline"
                  >
                    MotionGraphs Studio
                  </a>
                  . Want it inside your product? Use{" "}
                  <a href="/docs" className="text-blue-600 hover:underline">
                    MotionGraphs SDK
                  </a>{" "}
                  to embed a white-label editor into your website or web
                  platform.
                </p>
              </div>

              {/* Demo Image Placeholder */}
              <div className="bg-gray-900 rounded-lg overflow-hidden shadow-2xl w-full">
                <div className="bg-black p-3 flex items-center justify-between border-b border-gray-800">
                  <div className="flex items-center gap-3">
                    <Square className="w-4 h-4 text-white" />
                    <span className="text-white text-sm font-medium">
                      MotionGraphs
                    </span>
                    <span className="text-gray-500 text-xs ml-2">
                      Demo design
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-gray-400 text-xs">
                      For developers
                    </span>
                    <button className="px-3 py-1 bg-gray-800 text-white rounded text-xs hover:bg-gray-700">
                      Beautify
                    </button>
                    <button className="px-3 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">
                      Download
                    </button>
                  </div>
                </div>

                <div className="flex w-full">
                  {/* Left Toolbar */}
                  <div className="w-16 bg-[#1a1a1a] border-r border-gray-800 flex flex-col items-center py-4 gap-4 flex-shrink-0">
                    <div className="text-center">
                      <div className="w-8 h-8 flex items-center justify-center mb-0.5 text-white">
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <rect x="3" y="3" width="7" height="7"></rect>
                          <rect x="14" y="3" width="7" height="7"></rect>
                          <rect x="14" y="14" width="7" height="7"></rect>
                          <rect x="3" y="14" width="7" height="7"></rect>
                        </svg>
                      </div>
                      <span className="text-[10px] text-gray-400">
                        Templates
                      </span>
                    </div>
                    <div className="text-center">
                      <div className="w-8 h-8 flex items-center justify-center mb-0.5 text-gray-500">
                        <span className="text-sm">Tt</span>
                      </div>
                      <span className="text-[10px] text-gray-500">Text</span>
                    </div>
                    <div className="text-center">
                      <div className="w-8 h-8 flex items-center justify-center mb-0.5 text-gray-500">
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <rect
                            x="3"
                            y="3"
                            width="18"
                            height="18"
                            rx="2"
                          ></rect>
                          <circle cx="8.5" cy="8.5" r="1.5"></circle>
                          <path d="M21 15l-5-5L5 21"></path>
                        </svg>
                      </div>
                      <span className="text-[10px] text-gray-500">Photos</span>
                    </div>
                  </div>

                  {/* Canvas Area */}
                  <div className="flex-1 bg-[#2a2a2a] p-6 flex items-center justify-center min-w-0">
                    <div className="bg-white rounded shadow-xl w-full max-w-[600px] aspect-[3/2]">
                      <div className="grid grid-cols-2 gap-3 p-6 h-full">
                        <div className="relative rounded overflow-hidden">
                          <img
                            src="https://images.pexels.com/photos/1207918/pexels-photo-1207918.jpeg?auto=compress&cs=tinysrgb&w=300&h=200&fit=crop"
                            alt="Design element"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="relative rounded overflow-hidden">
                          <img
                            src="https://images.pexels.com/photos/1571460/pexels-photo-1571460.jpeg?auto=compress&cs=tinysrgb&w=300&h=200&fit=crop"
                            alt="Design element"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="relative rounded overflow-hidden">
                          <img
                            src="https://images.pexels.com/photos/1090638/pexels-photo-1090638.jpeg?auto=compress&cs=tinysrgb&w=300&h=200&fit=crop"
                            alt="Design element"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="relative rounded overflow-hidden bg-[#1a1a1a] flex items-center justify-center p-4">
                          <div className="text-center text-white">
                            <h3 className="text-base font-semibold mb-1">
                              MotionGraphs SDK
                            </h3>
                            <p className="text-[9px] text-gray-400 mb-3">
                              TRUSTED BY 200+ BUSINESSES
                            </p>
                            <h4 className="text-sm font-medium">
                              MotionGraphs Studio
                            </h4>
                            <p className="text-[9px] text-gray-400">
                              TRUSTED BY 100K+ CREATORS
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right Panel */}
                  <div className="w-48 bg-[#1a1a1a] border-l border-gray-800 flex-shrink-0"></div>
                </div>
              </div>
            </div>
          </section>

          {/* Additional Sections */}
          <section className="min-h-screen bg-[#1a1a1a] px-8 lg:px-12 py-16">
            <div className="w-full max-w-[1400px] mx-auto">
              <h2 className="text-4xl font-light mb-12 text-center">
                Everything you need to build
                <br />
                your visual content
              </h2>

              <div className="grid md:grid-cols-3 gap-6">
                {[
                  {
                    title: "Powerful Editor",
                    description:
                      "Full-featured design editor with layers, filters, and advanced tools",
                  },
                  {
                    title: "Template System",
                    description:
                      "Pre-built templates that can be customized to match your brand",
                  },
                  {
                    title: "API Integration",
                    description:
                      "RESTful API for automated image and video generation at scale",
                  },
                  {
                    title: "White Label",
                    description:
                      "Fully customizable interface that matches your brand identity",
                  },
                  {
                    title: "Asset Management",
                    description:
                      "Built-in storage for fonts, images, and design elements",
                  },
                  {
                    title: "Export Options",
                    description:
                      "Download in multiple formats: PNG, JPG, PDF, MP4, and more",
                  },
                ].map((feature, index) => (
                  <div
                    key={index}
                    className="p-6 bg-[#0f0f0f] rounded-lg border border-gray-800 hover:border-gray-700 transition-colors"
                  >
                    <h3 className="text-lg font-medium mb-3">
                      {feature.title}
                    </h3>
                    <p className="text-sm text-gray-400 leading-relaxed">
                      {feature.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Footer */}
          <footer className="bg-[#0f0f0f] border-t border-gray-800 px-8 lg:px-12 py-10">
            <div className="w-full max-w-[1400px] mx-auto">
              <div className="grid md:grid-cols-4 gap-8">
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <Square className="w-4 h-4" />
                    <span className="text-sm font-medium">MotionGraphs</span>
                  </div>
                  <p className="text-xs text-gray-500">
                    Modern image and video editing platform
                  </p>
                </div>
                <div>
                  <h4 className="text-sm font-medium mb-3">Product</h4>
                  <ul className="space-y-2 text-xs text-gray-400">
                    <li>
                      <a
                        href="/dashboard"
                        className="hover:text-white transition-colors"
                      >
                        Studio
                      </a>
                    </li>
                    <li>
                      <a
                        href="/docs"
                        className="hover:text-white transition-colors"
                      >
                        SDK
                      </a>
                    </li>
                    <li>
                      <a
                        href="/pricing"
                        className="hover:text-white transition-colors"
                      >
                        Pricing
                      </a>
                    </li>
                  </ul>
                </div>
                <div>
                  <h4 className="text-sm font-medium mb-3">Resources</h4>
                  <ul className="space-y-2 text-xs text-gray-400">
                    <li>
                      <a
                        href="/docs"
                        className="hover:text-white transition-colors"
                      >
                        Documentation
                      </a>
                    </li>
                    <li>
                      <a
                        href="#"
                        className="hover:text-white transition-colors"
                      >
                        Examples
                      </a>
                    </li>
                    <li>
                      <a
                        href="#"
                        className="hover:text-white transition-colors"
                      >
                        Community
                      </a>
                    </li>
                  </ul>
                </div>
                <div>
                  <h4 className="text-sm font-medium mb-3">Company</h4>
                  <ul className="space-y-2 text-xs text-gray-400">
                    <li>
                      <a
                        href="#"
                        className="hover:text-white transition-colors"
                      >
                        About
                      </a>
                    </li>
                    <li>
                      <a
                        href="#"
                        className="hover:text-white transition-colors"
                      >
                        Contact
                      </a>
                    </li>
                    <li>
                      <a
                        href="#"
                        className="hover:text-white transition-colors"
                      >
                        Legal
                      </a>
                    </li>
                  </ul>
                </div>
              </div>
              <div className="mt-10 pt-6 border-t border-gray-800 text-center text-xs text-gray-500">
                <p>&copy; 2025 MotionGraphs. All rights reserved.</p>
              </div>
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
};

export default LandingPage;
