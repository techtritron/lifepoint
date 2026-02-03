"use client";
import AutoBreadcrumb from "@/core/common-components/breadcrumb/AutoBreadcrumb";
import CommonFooter from "@/core/common-components/common-footer/commonFooter";
import { useState } from "react";
import { Rating } from "@smastrom/react-rating";
import "@smastrom/react-rating/style.css";

const UiRatingComponent = () => {
  const [rating1, setRating1] = useState(0);
  const [rating2, setRating2] = useState(0);
  const [rating3, setRating3] = useState(0);
  const [rating4, setRating4] = useState(0);
  const [rating5, setRating5] = useState(0);
  const [rating6, setRating6] = useState(0);
  const [hoverCount, setHoverCount] = useState(0);
  const [isLoading] = useState(false);

  const handleStarFocus = () => {
    setHoverCount((prevCount) => Math.min(prevCount + 1, 5));
  };

  const handleStarBlur = () => {
    setHoverCount(0);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
    }
  };

  return (
    <div className="page-wrapper cardhead">
      <div className="content">
        <AutoBreadcrumb title="Rating" />

        <div className="row">
          <div className="col-xxl-4 col-xl-6">
            <div className="card custom-card">
              <div className="card-header">
                <div className="card-title">Basic Rater</div>
              </div>
              <div className="card-body">
                <div className="d-flex flex-wrap align-items-center justify-content-between">
                  <p className="fs-14 mb-0 fw-semibold">
                    Show Some <span className="text-danger">❤</span> with rating
                    :
                  </p>
                  <Rating
                    style={{ maxWidth: 150 }}
                    value={rating2}
                    onChange={setRating2}
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="col-xxl-4 col-xl-6">
            <div className="card custom-card">
              <div className="card-header">
                <div className="card-title">5 star rater with steps</div>
              </div>
              <div className="card-body">
                <div className="d-flex flex-wrap align-items-center justify-content-between">
                  <p className="fs-14 mb-0 fw-semibold">
                    Dont forget to rate the product :
                  </p>
                  <Rating
                    style={{ maxWidth: 150 }}
                    value={rating3}
                    onChange={setRating3}
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="col-xxl-4 col-xl-12">
            <div className="card custom-card">
              <div className="card-header">
                <div className="card-title">Custom messages</div>
              </div>
              <div className="card-body">
                <div className="d-flex flex-wrap align-items-center justify-content-between">
                  <p className="fs-14 mb-0 fw-semibold">
                    Your rating is much appreciated👏 :
                  </p>
                  <Rating
                    style={{ maxWidth: 150 }}
                    value={rating1}
                    onChange={setRating1}
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="col-xxl-6 col-xl-6">
            <div className="card custom-card">
              <div className="card-header">
                <div className="card-title">
                  Unlimited number of stars readOnly
                </div>
              </div>
              <div className="card-body">
                <div className="d-flex flex-wrap align-items-center justify-content-between">
                  <p className="fs-14 mb-0 fw-semibold">Thanks for rating :</p>
                  <Rating
                    style={{ maxWidth: 300 }}
                    value={rating4}
                    onChange={setRating4}
                    items={10}
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="col-xxl-6 col-xl-6">
            <div className="card custom-card">
              <div className="card-header">
                <div className="card-title">
                  5 Star rater with custom isBusyText and simulated backend
                </div>
              </div>
              <div className="card-body">
                <div className="d-flex flex-wrap align-items-center justify-content-between">
                  <p className="fs-14 mb-0 fw-semibold">Thanks for rating :</p>
                  {isLoading ? (
                    <div>Loading...</div>
                  ) : (
                    <Rating
                      style={{ maxWidth: 150 }}
                      value={rating5}
                      onChange={setRating5}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
          <div className="col-xxl-4 col-xl-6">
            <div className="card custom-card">
              <div className="card-header">
                <div className="card-title">On hover event</div>
              </div>
              <div className="card-body">
                <div className="d-flex flex-wrap align-items-center justify-content-between">
                  <p className="fs-14 mb-0 fw-semibold">
                    Please give your valuable rating :
                  </p>
                  <div
                    className="d-flex flex-wrap align-items-center"
                    onFocus={handleStarFocus}
                    onBlur={handleStarBlur}
                    onKeyDown={handleKeyDown}
                    tabIndex={0}
                    style={{ cursor: "pointer" }}
                    role="group"
                    aria-label="Star rating with hover effect"
                  >
                    <Rating
                      style={{ maxWidth: 150 }}
                      value={rating6}
                      onChange={setRating6}
                      onHoverChange={setHoverCount}
                    />

                    <span className="live-rating badge bg-success ms-3">
                      {hoverCount || rating6}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          
        </div>
      </div>
      <CommonFooter />
    </div>
  );
};

export default UiRatingComponent;
